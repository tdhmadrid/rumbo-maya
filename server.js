import express from 'express';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { config } from './config.js';
import { db, tx, hashPassword, verifyPassword, bookingCode } from './db.js';
import { METHODS, createCharge, markPaid, isOrderPaid } from './payments/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// ---------- utilidades ----------
const httpError = (status, message) => Object.assign(new Error(message), { status });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
const nowIso = () => new Date().toISOString();
const sign = (v) => crypto.createHmac('sha256', config.secret).update(v).digest('base64url');

function makeSession(uid) {
  const p = `${uid}.${Date.now() + 7 * 864e5}`;
  return `${p}.${sign(p)}`;
}
function readSession(tok) {
  const [uid, exp, sig] = (tok || '').split('.');
  if (!uid || !exp || !sig) return null;
  const good = Buffer.from(sign(`${uid}.${exp}`));
  const got = Buffer.from(sig);
  if (good.length !== got.length || !crypto.timingSafeEqual(good, got)) return null;
  if (Number(exp) < Date.now()) return null;
  return Number(uid);
}
function parseCookies(h = '') {
  return Object.fromEntries(h.split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}

// ---------- middleware ----------
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; frame-ancestors 'none'",
  });
  next();
});
app.use(express.json({ limit: '100kb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
app.use((req, _res, next) => {
  const uid = readSession(parseCookies(req.headers.cookie).sid);
  req.user = uid ? db.prepare('SELECT id,email,name,phone,role FROM users WHERE id=?').get(uid) : null;
  next();
});
// CSRF: las escrituras deben ser JSON (un form de otro sitio no puede enviar eso sin preflight).
app.use('/api', (req, res, next) => {
  const isWebhook = req.path.startsWith('/webhooks/');
  if (!['GET', 'HEAD'].includes(req.method) && !isWebhook && !req.is('application/json')) return next(httpError(415, 'Se requiere JSON'));
  next();
});

const hits = new Map();
function rateLimit(max, windowMs) {
  return (req, _res, next) => {
    const k = `${req.ip}:${req.path}`;
    const now = Date.now();
    const h = (hits.get(k) || []).filter((t) => now - t < windowMs);
    if (h.length >= max) return next(httpError(429, 'Demasiados intentos, espera un momento'));
    h.push(now); hits.set(k, h); next();
  };
}
const requireUser = (req, _res, next) => (req.user ? next() : next(httpError(401, 'Inicia sesión')));
const requireRole = (role) => (req, _res, next) =>
  !req.user ? next(httpError(401, 'Inicia sesión')) : req.user.role !== role ? next(httpError(403, 'Sin permiso')) : next();
const getProvider = (req) => db.prepare('SELECT * FROM providers WHERE user_id=?').get(req.user.id);

// ---------- público: configuración y búsqueda de traslados ----------
const PLACES = config.site.places;
const VEHICLES = config.site.vehicles;
const placeOk = (id) => PLACES.some((p) => p.id === id);
const vehicle = (id) => VEHICLES.find((v) => v.id === id);
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

app.get('/api/config', (_req, res) => {
  const { name, tagline, contact } = config.site;
  res.json({
    name, tagline, places: PLACES, vehicles: VEHICLES, methods: METHODS,
    mode: config.paymentsMode,
    // Solo se expone el contacto que realmente esté configurado.
    contact: Object.fromEntries(Object.entries(contact || {}).filter(([, v]) => v)),
    stablecoinMxnRate: config.stablecoinMxnRate,
    currencies: { MXN: { rate: 1 }, USD: { rate: config.fx.USD }, EUR: { rate: config.fx.EUR } }, fxFeeBps: config.fxFeeBps,
  });
});

const ROUTE_SELECT = `
  SELECT r.id, r.origin, r.destination, r.vehicle, r.price_cents, r.duration_min, r.units_per_day, r.includes, p.business_name AS provider_name
  FROM routes r JOIN providers p ON p.id = r.provider_id
  WHERE r.status='active' AND p.status='approved'`;

function unitsLeft(route, date) {
  const used = db.prepare(`SELECT COUNT(*) n FROM bookings
    WHERE route_id=? AND (date=? OR (round_trip=1 AND return_date=?))
      AND (status='paid' OR (status='pending_payment' AND expires_at > ?))`).get(route.id, date, date, nowIso()).n;
  return Math.max(0, route.units_per_day - used);
}

// Búsqueda: rutas entre dos puntos (en cualquier sentido), con cupo de pasajeros y de unidades ese día.
app.get('/api/search', (req, res) => {
  const from = str(req.query.from, 30), to = str(req.query.to, 30);
  const pax = Math.max(1, Math.min(50, Number(req.query.pax) || 1));
  const date = str(req.query.date, 10), rdate = str(req.query.rdate, 10);
  const rt = req.query.rt === '1';
  if (!placeOk(from) || !placeOk(to) || from === to) throw httpError(400, 'Elige un origen y un destino distintos');
  const rows = db.prepare(`${ROUTE_SELECT} AND ((r.origin=? AND r.destination=?) OR (r.origin=? AND r.destination=?)) ORDER BY r.price_cents ASC`).all(from, to, to, from)
    .filter((r) => (vehicle(r.vehicle)?.maxPax || 0) >= pax)
    .map((r) => {
      let left = null;
      if (isDate(date)) { left = unitsLeft(r, date); if (rt && isDate(rdate)) left = Math.min(left, unitsLeft(r, rdate)); }
      return { ...r, available: left === null ? true : left > 0 };
    });
  res.json(rows);
});

// Rutas populares: pares de puntos con su precio más bajo.
app.get('/api/routes/popular', (_req, res) => {
  const rows = db.prepare(`SELECT CASE WHEN origin < destination THEN origin ELSE destination END a,
      CASE WHEN origin < destination THEN destination ELSE origin END b,
      MIN(price_cents) from_cents, MIN(duration_min) min, COUNT(*) offers
    FROM (${ROUTE_SELECT}) GROUP BY a, b ORDER BY offers DESC, from_cents ASC LIMIT 12`).all();
  res.json(rows);
});

app.get('/api/routes/:id', (req, res) => {
  const r = db.prepare(`${ROUTE_SELECT} AND r.id=?`).get(Number(req.params.id));
  if (!r) throw httpError(404, 'Ruta no disponible');
  res.json(r);
});

// ---------- auth ----------
function setSession(res, uid) {
  const secure = config.paymentsMode === 'live' ? '; Secure' : '';
  res.set('Set-Cookie', `sid=${makeSession(uid)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 86400}${secure}`);
}

app.post('/api/auth/register', rateLimit(10, 60000), wrap((req, res) => {
  const b = req.body || {};
  const name = str(b.name, 100), email = str(b.email, 200).toLowerCase(), phone = str(b.phone, 30), password = String(b.password || '');
  const role = b.role === 'provider' ? 'provider' : 'customer';
  if (name.length < 2) throw httpError(400, 'Escribe tu nombre');
  if (!isEmail(email)) throw httpError(400, 'Correo inválido');
  if (password.length < 8) throw httpError(400, 'La contraseña debe tener al menos 8 caracteres');
  if (role === 'provider') {
    if (str(b.businessName, 120).length < 2) throw httpError(400, 'Escribe el nombre de tu negocio');
    if (phone.replace(/\D/g, '').length < 8) throw httpError(400, 'Teléfono inválido');
  }
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) throw httpError(409, 'Ese correo ya está registrado');
  const uid = tx(() => {
    const r = db.prepare('INSERT INTO users (email,name,phone,password_hash,role) VALUES (?,?,?,?,?)')
      .run(email, name, phone, hashPassword(password), role);
    if (role === 'provider') {
      db.prepare('INSERT INTO providers (user_id,business_name,description,base_place) VALUES (?,?,?,?)')
        .run(r.lastInsertRowid, str(b.businessName, 120), str(b.description, 1000), str(b.basePlace, 40));
    }
    return Number(r.lastInsertRowid);
  });
  setSession(res, uid);
  res.status(201).json(db.prepare('SELECT id,email,name,phone,role FROM users WHERE id=?').get(uid));
}));

app.post('/api/auth/login', rateLimit(10, 60000), wrap((req, res) => {
  const email = str(req.body?.email, 200).toLowerCase();
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
  if (!u || !verifyPassword(String(req.body?.password || ''), u.password_hash)) throw httpError(401, 'Correo o contraseña incorrectos');
  setSession(res, u.id);
  res.json({ id: u.id, email: u.email, name: u.name, phone: u.phone, role: u.role });
}));

app.post('/api/auth/logout', (_req, res) => {
  res.set('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  if (!req.user) return res.json(null);
  const provider = req.user.role === 'provider' ? getProvider(req) : null;
  res.json({ ...req.user, provider: provider && { id: provider.id, status: provider.status, business_name: provider.business_name } });
});

// ---------- reservas ----------
// Importe a cobrar en la divisa elegida: MXN tal cual; USD/EUR = MXN / tipo de cambio + cargo por conversión (2.5 % por defecto).
export function chargeIn(totalCents, currency) {
  if (currency === 'MXN') return { rate: 1, cents: totalCents };
  const rate = config.fx[currency];
  return { rate, cents: Math.round((totalCents / rate) * (1 + config.fxFeeBps / 10000)) };
}
function bookingView(b) {
  const r = db.prepare('SELECT r.vehicle, r.duration_min, p.business_name provider_name FROM routes r JOIN providers p ON p.id=r.provider_id WHERE r.id=?').get(b.route_id);
  const payments = db.prepare('SELECT id,method,status,details,expires_at,paid_at,created_at FROM payments WHERE booking_id=? ORDER BY id DESC').all(b.id)
    .map((p) => ({ ...p, details: JSON.parse(p.details) }));
  return {
    code: b.code, status: b.status, from: b.from_place, to: b.to_place, date: b.date, time: b.time, passengers: b.passengers,
    round_trip: !!b.round_trip, return_date: b.return_date, return_time: b.return_time, flight: b.flight, pickup_note: b.pickup_note, dropoff_note: b.dropoff_note,
    total_cents: b.total_cents, currency: b.currency, fx_rate: b.fx_rate, charge_cents: b.charge_cents ?? b.total_cents, fx_fee_bps: b.currency === 'MXN' ? 0 : config.fxFeeBps,
    customer_name: b.customer_name, customer_email: b.customer_email, expires_at: b.expires_at,
    route: { id: b.route_id, vehicle: r.vehicle, duration_min: r.duration_min, provider_name: r.provider_name }, payments,
  };
}

function loadBooking(req, { requireAccess = true } = {}) {
  const b = db.prepare('SELECT * FROM bookings WHERE code=?').get(str(req.params.code, 20).toUpperCase());
  if (!b) throw httpError(404, 'Reserva no encontrada');
  if (requireAccess) {
    const email = str(req.query.email || req.body?.email, 200).toLowerCase();
    const u = req.user;
    const owner = u && (u.id === b.customer_id || u.role === 'admin' ||
      (u.role === 'provider' && db.prepare('SELECT 1 FROM routes r JOIN providers p ON p.id=r.provider_id WHERE r.id=? AND p.user_id=?').get(b.route_id, u.id)));
    if (!owner && email !== b.customer_email.toLowerCase()) throw httpError(404, 'Reserva no encontrada');
  }
  if (b.status === 'pending_payment' && b.expires_at < nowIso()) {
    db.prepare("UPDATE bookings SET status='expired' WHERE id=? AND status='pending_payment'").run(b.id);
    db.prepare("UPDATE payments SET status='expired' WHERE booking_id=? AND status='pending'").run(b.id);
    b.status = 'expired';
  }
  return b;
}

app.post('/api/bookings', rateLimit(20, 60000), wrap((req, res) => {
  const b = req.body || {};
  const from = str(b.from, 30), to = str(b.to, 30);
  const date = str(b.date, 10), time = str(b.time, 5), pax = Number(b.passengers);
  const roundTrip = b.roundTrip === true;
  const rdate = str(b.returnDate, 10), rtime = str(b.returnTime, 5);
  const currency = ['MXN', 'USD', 'EUR'].includes(b.currency) ? b.currency : 'MXN';
  const name = str(b.name, 100), email = str(b.email, 200).toLowerCase(), phone = str(b.phone, 30);
  const today = new Date().toISOString().slice(0, 10);
  if (!placeOk(from) || !placeOk(to) || from === to) throw httpError(400, 'Origen o destino inválido');
  if (!isDate(date) || date < today) throw httpError(400, 'Fecha inválida');
  if (date > new Date(Date.now() + 366 * 864e5).toISOString().slice(0, 10)) throw httpError(400, 'Fecha demasiado lejana');
  if (!isTime(time)) throw httpError(400, 'Hora inválida');
  if (!Number.isInteger(pax) || pax < 1 || pax > 50) throw httpError(400, 'Número de pasajeros inválido');
  if (roundTrip) {
    if (!isDate(rdate) || rdate < date) throw httpError(400, 'La fecha de regreso no puede ser anterior a la de ida');
    if (!isTime(rtime)) throw httpError(400, 'Hora de regreso inválida');
    if (rdate === date && rtime <= time) throw httpError(400, 'La hora de regreso debe ser posterior a la de ida');
  }
  if (name.length < 2) throw httpError(400, 'Escribe tu nombre');
  if (!isEmail(email)) throw httpError(400, 'Correo inválido');
  if (phone.replace(/\D/g, '').length < 8) throw httpError(400, 'Teléfono inválido');

  const code = tx(() => {
    const r = db.prepare(`${ROUTE_SELECT} AND r.id=?`).get(Number(b.routeId));
    const okDir = r && ((r.origin === from && r.destination === to) || (r.origin === to && r.destination === from));
    if (!okDir) throw httpError(404, 'Ruta no disponible');
    if ((vehicle(r.vehicle)?.maxPax || 0) < pax) throw httpError(409, 'Ese vehículo no tiene capacidad para tantos pasajeros');
    if (unitsLeft(r, date) < 1 || (roundTrip && unitsLeft(r, rdate) < 1)) throw httpError(409, 'Ya no hay vehículos disponibles para esa fecha');
    const prov = db.prepare('SELECT p.commission_bps FROM providers p JOIN routes r ON r.provider_id=p.id WHERE r.id=?').get(r.id);
    const bps = prov.commission_bps ?? config.defaultCommissionBps;
    const total = r.price_cents * (roundTrip ? 2 : 1);
    const commission = Math.round((total * bps) / 10000);
    const fx = chargeIn(total, currency);
    const c = bookingCode();
    db.prepare(`INSERT INTO bookings (code,route_id,customer_id,from_place,to_place,date,time,passengers,round_trip,return_date,return_time,flight,pickup_note,dropoff_note,
        customer_name,customer_email,customer_phone,total_cents,commission_cents,provider_cents,expires_at,currency,fx_rate,charge_cents)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(c, r.id, req.user?.id ?? null, from, to, date, time, pax, roundTrip ? 1 : 0, roundTrip ? rdate : null, roundTrip ? rtime : null,
        str(b.flight, 20), str(b.pickupNote, 200), str(b.dropoffNote, 200), name, email, phone, total, commission, total - commission,
        new Date(Date.now() + config.bookingHoldMinutes * 60000).toISOString(), currency, fx.rate, fx.cents);
    return c;
  });
  res.status(201).json({ code });
}));

app.get('/api/bookings/:code', wrap((req, res) => res.json(bookingView(loadBooking(req)))));

app.post('/api/bookings/:code/pay', rateLimit(20, 60000), wrap(async (req, res) => {
  const booking = loadBooking(req);
  if (booking.status !== 'pending_payment') throw httpError(409, booking.status === 'paid' ? 'Esta reserva ya está pagada' : 'La reserva ya no está disponible');
  const method = str(req.body?.method, 10);
  if (!METHODS.some((m) => m.id === method)) throw httpError(400, 'Método de pago inválido');
  if (booking.currency !== 'MXN' && (method === 'spei' || method === 'oxxo')) throw httpError(400, 'SPEI y OXXO solo cobran en pesos mexicanos. Con USD o EUR paga con tarjeta o cripto');

  // Reutiliza un pago pendiente vigente del mismo método (evita duplicar referencias).
  const existing = db.prepare("SELECT id FROM payments WHERE booking_id=? AND method=? AND status='pending' AND (expires_at IS NULL OR expires_at > ?)")
    .get(booking.id, method, nowIso());
  if (existing && method !== 'card') return res.json(bookingView(booking));

  const charge = await createCharge({
    method, booking, description: `Traslado ${booking.from_place} → ${booking.to_place}${booking.round_trip ? ' (ida y vuelta)' : ''}`,
    cardToken: str(req.body?.cardToken, 200),
    customer: { name: booking.customer_name, email: booking.customer_email, phone: booking.customer_phone },
  });
  const gateway = config.paymentsMode === 'sandbox' ? 'sandbox' : (method === 'crypto' ? 'crypto' : 'conekta');
  const r = db.prepare('INSERT INTO payments (booking_id,method,gateway,status,gateway_ref,details,expires_at) VALUES (?,?,?,?,?,?,?)')
    .run(booking.id, method, gateway, 'pending', charge.gatewayRef, JSON.stringify(charge.details || {}), charge.expiresAt || null);
  if (charge.status === 'paid') markPaid(Number(r.lastInsertRowid));
  else if (charge.status === 'failed') db.prepare("UPDATE payments SET status='failed' WHERE id=?").run(r.lastInsertRowid);
  const fresh = db.prepare('SELECT * FROM bookings WHERE id=?').get(booking.id);
  if (charge.status === 'failed') {
    return res.status(402).json({ error: charge.details?.reason || 'Pago rechazado', booking: bookingView(fresh) });
  }
  res.json(bookingView(fresh));
}));

// Solo sandbox: simula que el banco / la blockchain confirmó el pago.
app.post('/api/sandbox/confirm/:code', wrap((req, res) => {
  if (config.paymentsMode !== 'sandbox') throw httpError(404, 'No disponible');
  const booking = loadBooking(req);
  const p = db.prepare("SELECT id FROM payments WHERE booking_id=? AND status='pending' ORDER BY id DESC").get(booking.id);
  if (!p) throw httpError(409, 'No hay pago pendiente');
  markPaid(p.id);
  res.json(bookingView(db.prepare('SELECT * FROM bookings WHERE id=?').get(booking.id)));
}));

// ---------- webhooks ----------
app.post('/api/webhooks/conekta', wrap(async (req, res) => {
  const orderId = req.body?.data?.object?.id || req.body?.data?.object?.order_id;
  if (req.body?.type === 'order.paid' && orderId) {
    const p = db.prepare("SELECT id FROM payments WHERE gateway='conekta' AND gateway_ref=?").get(orderId);
    // Se verifica contra la API de Conekta, no se confía en el cuerpo recibido.
    if (p && (await isOrderPaid('conekta', orderId))) markPaid(p.id);
  }
  res.json({ ok: true });
}));

app.post('/api/webhooks/crypto', wrap((req, res) => {
  // Contrato genérico: cuerpo {reference, status:'confirmed'} firmado con HMAC-SHA256 en x-signature.
  if (!config.cryptoWebhookSecret) throw httpError(503, 'Webhook crypto no configurado');
  const expected = crypto.createHmac('sha256', config.cryptoWebhookSecret).update(req.rawBody || '').digest('hex');
  const got = String(req.headers['x-signature'] || '');
  if (got.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected))) throw httpError(401, 'Firma inválida');
  const p = db.prepare("SELECT id FROM payments WHERE gateway='crypto' AND gateway_ref=?").get(String(req.body?.reference || ''));
  if (p && req.body?.status === 'confirmed') markPaid(p.id);
  res.json({ ok: true });
}));

// ---------- panel del proveedor ----------
const prov = [requireRole('provider')];

app.get('/api/provider/me', ...prov, (req, res) => {
  const p = getProvider(req);
  const bal = db.prepare(`SELECT
      COALESCE(SUM(CASE WHEN status='pending' THEN amount_cents END),0) pending,
      COALESCE(SUM(CASE WHEN status='paid' THEN amount_cents END),0) paid FROM payouts WHERE provider_id=?`).get(p.id);
  res.json({ ...p, balance: bal, effective_commission_bps: p.commission_bps ?? config.defaultCommissionBps });
});

app.put('/api/provider/me', ...prov, (req, res) => {
  const b = req.body || {}; const p = getProvider(req);
  const method = ['spei', 'usdt', ''].includes(b.payout_method) ? b.payout_method : '';
  const account = str(b.payout_account, 120).replace(/\s/g, '');
  if (method === 'spei' && !/^\d{18}$/.test(account)) throw httpError(400, 'La CLABE debe tener 18 dígitos');
  db.prepare('UPDATE providers SET business_name=?, description=?, base_place=?, payout_method=?, payout_account=?, payout_holder=? WHERE id=?')
    .run(str(b.business_name, 120) || p.business_name, str(b.description, 1000), str(b.base_place, 40), method, account, str(b.payout_holder, 120), p.id);
  res.json({ ok: true });
});

function routeInput(b) {
  const origin = str(b.origin, 30), destination = str(b.destination, 30), v = str(b.vehicle, 20);
  if (!placeOk(origin) || !placeOk(destination)) throw httpError(400, 'Origen o destino inválido');
  if (origin === destination) throw httpError(400, 'El origen y el destino deben ser distintos');
  if (!vehicle(v)) throw httpError(400, 'Vehículo inválido');
  const price = Math.round(Number(b.price_mxn) * 100);
  if (!Number.isFinite(price) || price < 5000 || price > 100000000) throw httpError(400, 'Precio inválido');
  const dur = Number(b.duration_min);
  if (!Number.isInteger(dur) || dur < 5 || dur > 1440) throw httpError(400, 'Duración inválida (minutos)');
  const units = Number(b.units_per_day);
  if (!Number.isInteger(units) || units < 1 || units > 100) throw httpError(400, 'Unidades por día inválidas');
  return { origin, destination, vehicle: v, price, dur, units, includes: str(b.includes, 300), status: b.status === 'paused' ? 'paused' : 'active' };
}
const dupRoute = (pid, i, exceptId = 0) => db.prepare(`SELECT 1 FROM routes WHERE provider_id=? AND vehicle=? AND id<>? AND
  ((origin=? AND destination=?) OR (origin=? AND destination=?))`).get(pid, i.vehicle, exceptId, i.origin, i.destination, i.destination, i.origin);

app.get('/api/provider/routes', ...prov, (req, res) => {
  res.json(db.prepare('SELECT * FROM routes WHERE provider_id=? ORDER BY id DESC').all(getProvider(req).id));
});

app.post('/api/provider/routes', ...prov, (req, res) => {
  const p = getProvider(req); const i = routeInput(req.body || {});
  if (dupRoute(p.id, i)) throw httpError(409, 'Ya tienes esa ruta con ese vehículo (las rutas funcionan en ambos sentidos)');
  const r = db.prepare('INSERT INTO routes (provider_id,origin,destination,vehicle,price_cents,duration_min,units_per_day,includes,status) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(p.id, i.origin, i.destination, i.vehicle, i.price, i.dur, i.units, i.includes, i.status);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/provider/routes/:id', ...prov, (req, res) => {
  const p = getProvider(req); const i = routeInput(req.body || {}); const id = Number(req.params.id);
  if (dupRoute(p.id, i, id)) throw httpError(409, 'Ya tienes esa ruta con ese vehículo');
  const r = db.prepare('UPDATE routes SET origin=?,destination=?,vehicle=?,price_cents=?,duration_min=?,units_per_day=?,includes=?,status=? WHERE id=? AND provider_id=?')
    .run(i.origin, i.destination, i.vehicle, i.price, i.dur, i.units, i.includes, i.status, id, p.id);
  if (!r.changes) throw httpError(404, 'Ruta no encontrada');
  res.json({ ok: true });
});

// Viajes: lo que el operador necesita para despachar (próximos primero).
app.get('/api/provider/bookings', ...prov, (req, res) => {
  res.json(db.prepare(`SELECT b.code,b.from_place,b.to_place,b.date,b.time,b.passengers,b.round_trip,b.return_date,b.return_time,b.flight,b.pickup_note,b.dropoff_note,
      b.status,b.total_cents,b.commission_cents,b.provider_cents,b.customer_name,b.customer_phone,b.customer_email,r.vehicle
    FROM bookings b JOIN routes r ON r.id=b.route_id WHERE r.provider_id=? AND b.status IN ('paid','pending_payment')
    ORDER BY (b.date < date('now')), b.date, b.time LIMIT 300`).all(getProvider(req).id));
});

// ---------- admin ----------
const admin = [requireRole('admin')];

app.get('/api/admin/summary', ...admin, (_req, res) => {
  res.json({
    gmv_cents: db.prepare("SELECT COALESCE(SUM(total_cents),0) n FROM bookings WHERE status='paid'").get().n,
    commission_cents: db.prepare("SELECT COALESCE(SUM(commission_cents),0) n FROM bookings WHERE status='paid'").get().n,
    bookings_paid: db.prepare("SELECT COUNT(*) n FROM bookings WHERE status='paid'").get().n,
    pending_payouts_cents: db.prepare("SELECT COALESCE(SUM(amount_cents),0) n FROM payouts WHERE status='pending'").get().n,
    providers_pending: db.prepare("SELECT COUNT(*) n FROM providers WHERE status='pending'").get().n,
    default_commission_bps: config.defaultCommissionBps,
  });
});

app.get('/api/admin/providers', ...admin, (_req, res) => {
  res.json(db.prepare(`SELECT p.*, u.email, u.phone, u.name,
    (SELECT COUNT(*) FROM routes WHERE provider_id=p.id) routes FROM providers p JOIN users u ON u.id=p.user_id ORDER BY p.id DESC`).all());
});

app.post('/api/admin/providers/:id', ...admin, (req, res) => {
  const status = req.body?.status;
  if (!['approved', 'pending', 'suspended'].includes(status)) throw httpError(400, 'Estado inválido');
  let bps = null;
  if (req.body?.commission_bps !== undefined && req.body.commission_bps !== null && req.body.commission_bps !== '') {
    bps = Number(req.body.commission_bps);
    if (!Number.isInteger(bps) || bps < 0 || bps > 5000) throw httpError(400, 'Comisión inválida (0–5000 pb)');
  }
  const r = db.prepare('UPDATE providers SET status=?, commission_bps=? WHERE id=?').run(status, bps, Number(req.params.id));
  if (!r.changes) throw httpError(404, 'Proveedor no encontrado');
  res.json({ ok: true });
});

app.get('/api/admin/payouts', ...admin, (_req, res) => {
  res.json(db.prepare(`SELECT po.id,po.amount_cents,po.status,po.created_at,po.paid_at,po.reference,p.business_name,p.payout_method,p.payout_account,p.payout_holder,b.code
    FROM payouts po JOIN providers p ON p.id=po.provider_id JOIN bookings b ON b.id=po.booking_id ORDER BY po.status ASC, po.id DESC LIMIT 300`).all());
});

app.post('/api/admin/payouts/:id/paid', ...admin, (req, res) => {
  const r = db.prepare("UPDATE payouts SET status='paid', paid_at=datetime('now'), reference=? WHERE id=? AND status='pending'")
    .run(str(req.body?.reference, 120), Number(req.params.id));
  if (!r.changes) throw httpError(404, 'Pago pendiente no encontrado');
  res.json({ ok: true });
});

app.get('/api/admin/bookings', ...admin, (_req, res) => {
  res.json(db.prepare(`SELECT b.code,b.date,b.time,b.passengers,b.from_place,b.to_place,b.round_trip,b.status,b.total_cents,b.commission_cents,b.customer_name,b.customer_email,r.vehicle,p.business_name
    FROM bookings b JOIN routes r ON r.id=b.route_id JOIN providers p ON p.id=r.provider_id ORDER BY b.id DESC LIMIT 200`).all());
});

// ---------- estáticos y errores ----------
app.use('/api', (_req, _res, next) => next(httpError(404, 'No encontrado')));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], maxAge: '5m' }));

app.use((err, _req, res, _next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Error interno del servidor' : err.message });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { seed } = await import('./seed.js');
  await seed();
  app.listen(config.port, () => {
    console.log(`${config.site.name} en http://localhost:${config.port}  (pagos: ${config.paymentsMode})`);
  });
}
