// Genera demo/index.html: la parte del cliente como página autocontenida (API simulada en el navegador).
import fs from 'node:fs';

const site = JSON.parse(fs.readFileSync('site.json', 'utf8'));
const css = fs.readFileSync('public/styles.css', 'utf8');
let app = fs.readFileSync('public/app.js', 'utf8');

const must = (src, from, to) => { if (!src.includes(from)) throw new Error('No encontrado: ' + from.slice(0, 50)); return src.split(from).join(to); };

// Navegación virtual (los artefactos no conservan #/rutas en la URL).
app = must(app, "window.addEventListener('hashchange', route);", "document.addEventListener('click', (e) => { const a = e.target.closest('a[href^=\"#/\"]'); if (a) { e.preventDefault(); vh.value = a.getAttribute('href'); } });");
app = app.split('location.hash').join('vh.value');

const P = ['DEMO · Caribe Transfers', 'DEMO · Ruta Peninsular', 'DEMO · Riviera Van'];
// [proveedor, origen, destino, vehículo, precio MXN, minutos, unidades/día, incluye]  — precios de EJEMPLO
const R = [
  [0, 'cun', 'cancun-hotelera', 'sedan', 650, 25, 4, 'Seguimiento de vuelo, agua, espera de 60 min'], [0, 'cun', 'cancun-hotelera', 'van', 850, 25, 3, 'Seguimiento de vuelo, agua, espera de 60 min'], [2, 'cun', 'cancun-hotelera', 'suv', 780, 25, 2, 'Seguimiento de vuelo, agua'],
  [0, 'cun', 'playa', 'sedan', 1350, 70, 4, 'Seguimiento de vuelo, agua, espera de 60 min'], [0, 'cun', 'playa', 'van', 1750, 70, 3, 'Seguimiento de vuelo, agua, espera de 60 min'], [2, 'cun', 'playa', 'suv', 1500, 70, 3, 'Seguimiento de vuelo, agua, asiento para niños bajo solicitud'], [2, 'cun', 'playa', 'minibus', 3200, 70, 2, 'Seguimiento de vuelo, agua'],
  [0, 'cun', 'tulum', 'sedan', 2300, 105, 3, 'Seguimiento de vuelo, agua'], [2, 'cun', 'tulum', 'van', 2900, 105, 3, 'Seguimiento de vuelo, agua, espera de 60 min'], [2, 'cun', 'akumal', 'suv', 1950, 90, 2, 'Seguimiento de vuelo, agua'],
  [0, 'cun', 'puerto-morelos', 'sedan', 900, 35, 3, 'Seguimiento de vuelo, agua'], [0, 'cun', 'puerto-juarez', 'sedan', 700, 30, 3, 'Seguimiento de vuelo'],
  [1, 'cun', 'chiquila', 'van', 3400, 150, 2, 'Seguimiento de vuelo, agua, llegada a tiempo para el ferry'], [1, 'cun', 'valladolid', 'van', 3300, 120, 2, 'Seguimiento de vuelo, agua'], [1, 'cun', 'chichen', 'van', 3600, 140, 2, 'Seguimiento de vuelo, agua'], [1, 'cun', 'merida', 'van', 5200, 270, 2, 'Seguimiento de vuelo, agua, parada de descanso'],
  [2, 'playa', 'tulum', 'sedan', 1100, 55, 4, 'Agua'], [2, 'playa', 'tulum', 'van', 1500, 55, 3, 'Agua'], [2, 'playa', 'akumal', 'sedan', 700, 30, 3, 'Agua'],
  [0, 'tqo', 'tulum', 'sedan', 700, 25, 3, 'Seguimiento de vuelo, agua'], [0, 'tqo', 'playa', 'suv', 1750, 60, 2, 'Seguimiento de vuelo, agua'], [0, 'tqo', 'bacalar', 'van', 3900, 150, 2, 'Seguimiento de vuelo, agua'],
  [1, 'mid', 'merida', 'sedan', 550, 25, 4, 'Seguimiento de vuelo, agua'], [1, 'mid', 'chichen', 'van', 3200, 130, 2, 'Seguimiento de vuelo, agua'], [1, 'valladolid', 'chichen', 'sedan', 900, 40, 3, 'Espera de 3 horas en la zona arqueológica'], [1, 'cancun-centro', 'cancun-hotelera', 'sedan', 400, 20, 4, ''],
].map(([p, origin, destination, vehicle, price, duration_min, units_per_day, includes], i) => ({ id: i + 1, provider_name: P[p], origin, destination, vehicle, price_cents: price * 100, duration_min, units_per_day, includes }));

const methods = [
  { id: 'spei', name: 'Transferencia SPEI', note: 'Desde cualquier banco mexicano, 24/7', emoji: '🏦' },
  { id: 'card', name: 'Tarjeta de crédito o débito', note: 'Visa, Mastercard, Amex', emoji: '💳' },
  { id: 'oxxo', name: 'Efectivo en OXXO', note: 'Paga con una referencia', emoji: '🏪' },
  { id: 'crypto', name: 'Criptomonedas', note: 'USDT (TRC-20)', emoji: '🪙' },
];
const config = { demo: true, name: site.name, tagline: site.tagline, places: site.places, vehicles: site.vehicles, methods, mode: 'sandbox', contact: {}, stablecoinMxnRate: 18, currencies: { MXN: { rate: 1 }, USD: { rate: 18 }, EUR: { rate: 21 } }, fxFeeBps: 250 };

const shim = `
const DB = { routes: ${JSON.stringify(R)}, config: ${JSON.stringify(config)}, bookings: {}, seq: 0 };
let vcur = '#/';
const vh = { get value() { return vcur; }, set value(v) { vcur = v; route(); } };
const J = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const E = (status, error, extra = {}) => J({ error, ...extra }, status);
const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
const nowIso = () => new Date().toISOString();
const maxPax = (v) => DB.config.vehicles.find((x) => x.id === v)?.maxPax || 0;
const pubR = (r) => ({ id: r.id, origin: r.origin, destination: r.destination, vehicle: r.vehicle, price_cents: r.price_cents, duration_min: r.duration_min, units_per_day: r.units_per_day, includes: r.includes, provider_name: r.provider_name });
function clabe(seed) { const base = '646180' + String(seed).padStart(11, '0'); const w = [3, 7, 1]; const s = [...base].reduce((a, d, i) => a + ((Number(d) * w[i % 3]) % 10), 0); return base + ((10 - (s % 10)) % 10); }
function unitsLeft(r, date) { const used = Object.values(DB.bookings).filter((b) => b.route_id === r.id && (b.date === date || (b.round_trip && b.return_date === date)) && (b.status === 'paid' || b.status === 'pending_payment')).length; return Math.max(0, r.units_per_day - used); }
function bview(b) { const r = DB.routes.find((x) => x.id === b.route_id); return { code: b.code, status: b.status, from: b.from, to: b.to, date: b.date, time: b.time, passengers: b.passengers, round_trip: b.round_trip, return_date: b.return_date, return_time: b.return_time, flight: b.flight, pickup_note: b.pickup_note, dropoff_note: b.dropoff_note, total_cents: b.total_cents, currency: b.currency, fx_rate: b.fx_rate, charge_cents: b.charge_cents, fx_fee_bps: b.currency === 'MXN' ? 0 : DB.config.fxFeeBps, customer_name: b.customer_name, customer_email: b.customer_email, expires_at: b.expires_at, route: { id: r.id, vehicle: r.vehicle, duration_min: r.duration_min, provider_name: r.provider_name }, payments: [...b.payments].reverse() }; }
function access(code, email) { const b = DB.bookings[String(code).toUpperCase()]; if (!b || String(email || '').toLowerCase() !== b.customer_email) return null; return b; }
const okPlace = (id) => DB.config.places.some((p) => p.id === id);
const okDate = (d) => /^\\d{4}-\\d{2}-\\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(d));
const okTime = (t) => /^([01]\\d|2[0-3]):[0-5]\\d$/.test(t || '');
const realFetch = window.fetch.bind(window);
window.fetch = async (url, opts = {}) => {
  if (!String(url).startsWith('/api')) return realFetch(url, opts);
  const u = new URL(url, 'http://x'); const p = u.pathname.replace(/^\\/api/, ''); const q = u.searchParams; const m = (opts.method || 'GET').toUpperCase();
  const body = opts.body ? JSON.parse(opts.body) : {};
  let r;
  if (p === '/config') return J(DB.config);
  if (p === '/me') return J(null);
  if (p === '/search') {
    const from = q.get('from'), to = q.get('to'), pax = Math.max(1, Number(q.get('pax')) || 1), date = q.get('date'), rdate = q.get('rdate'), rt = q.get('rt') === '1';
    if (!okPlace(from) || !okPlace(to) || from === to) return E(400, 'Elige un origen y un destino distintos');
    const rows = DB.routes.filter((x) => (x.origin === from && x.destination === to) || (x.origin === to && x.destination === from)).filter((x) => maxPax(x.vehicle) >= pax).sort((a, b) => a.price_cents - b.price_cents)
      .map((x) => { let left = null; if (okDate(date)) { left = unitsLeft(x, date); if (rt && okDate(rdate)) left = Math.min(left, unitsLeft(x, rdate)); } return { ...pubR(x), available: left === null ? true : left > 0 }; });
    return J(rows);
  }
  if (p === '/routes/popular') {
    const g = {};
    DB.routes.forEach((x) => { const [a, b] = x.origin < x.destination ? [x.origin, x.destination] : [x.destination, x.origin]; const k = a + '|' + b; g[k] = g[k] || { a, b, from_cents: Infinity, min: Infinity, offers: 0 }; g[k].from_cents = Math.min(g[k].from_cents, x.price_cents); g[k].min = Math.min(g[k].min, x.duration_min); g[k].offers++; });
    return J(Object.values(g).sort((a, b) => b.offers - a.offers || a.from_cents - b.from_cents).slice(0, 12));
  }
  if ((r = p.match(/^\\/routes\\/(\\d+)$/))) { const x = DB.routes.find((y) => y.id === Number(r[1])); return x ? J(pubR(x)) : E(404, 'Ruta no disponible'); }
  if (p === '/bookings' && m === 'POST') {
    const x = DB.routes.find((y) => y.id === Number(body.routeId)); const pax = Number(body.passengers); const today = nowIso().slice(0, 10); const rt = body.roundTrip === true; const cc = ['MXN', 'USD', 'EUR'].includes(body.currency) ? body.currency : 'MXN';
    if (!okPlace(body.from) || !okPlace(body.to) || body.from === body.to) return E(400, 'Origen o destino inválido');
    if (!okDate(body.date) || body.date < today) return E(400, 'Fecha inválida');
    if (!okTime(body.time)) return E(400, 'Hora inválida');
    if (!Number.isInteger(pax) || pax < 1) return E(400, 'Número de pasajeros inválido');
    if (rt) { if (!okDate(body.returnDate) || body.returnDate < body.date) return E(400, 'La fecha de regreso no puede ser anterior a la de ida'); if (!okTime(body.returnTime)) return E(400, 'Hora de regreso inválida'); if (body.returnDate === body.date && body.returnTime <= body.time) return E(400, 'La hora de regreso debe ser posterior a la de ida'); }
    if (String(body.name || '').trim().length < 2) return E(400, 'Escribe tu nombre');
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(body.email || '')) return E(400, 'Correo inválido');
    if (String(body.phone || '').replace(/\\D/g, '').length < 8) return E(400, 'Teléfono inválido');
    if (!x || !((x.origin === body.from && x.destination === body.to) || (x.origin === body.to && x.destination === body.from))) return E(404, 'Ruta no disponible');
    if (maxPax(x.vehicle) < pax) return E(409, 'Ese vehículo no tiene capacidad para tantos pasajeros');
    if (unitsLeft(x, body.date) < 1 || (rt && unitsLeft(x, body.returnDate) < 1)) return E(409, 'Ya no hay vehículos disponibles para esa fecha');
    const code = 'RM-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
    DB.bookings[code] = { code, route_id: x.id, from: body.from, to: body.to, date: body.date, time: body.time, passengers: pax, round_trip: rt, return_date: rt ? body.returnDate : null, return_time: rt ? body.returnTime : null, flight: String(body.flight || '').slice(0, 20), pickup_note: String(body.pickupNote || '').slice(0, 200), dropoff_note: String(body.dropoffNote || '').slice(0, 200), customer_name: body.name.trim(), customer_email: body.email.trim().toLowerCase(), customer_phone: body.phone, total_cents: x.price_cents * (rt ? 2 : 1), currency: cc, fx_rate: DB.config.currencies[cc].rate, charge_cents: Math.round(x.price_cents * (rt ? 2 : 1) / DB.config.currencies[cc].rate * (cc === 'MXN' ? 1 : 1 + DB.config.fxFeeBps / 10000)), status: 'pending_payment', expires_at: new Date(Date.now() + 864e5).toISOString(), payments: [] };
    return J({ code }, 201);
  }
  if ((r = p.match(/^\\/bookings\\/([^/]+)\\/pay$/)) && m === 'POST') {
    const b = access(r[1], body.email); if (!b) return E(404, 'Reserva no encontrada');
    if (b.status !== 'pending_payment') return E(409, b.status === 'paid' ? 'Esta reserva ya está pagada' : 'La reserva ya no está disponible');
    const method = body.method; if (b.currency !== 'MXN' && (method === 'spei' || method === 'oxxo')) return E(400, 'SPEI y OXXO solo cobran en pesos mexicanos. Con USD o EUR paga con tarjeta o cripto'); const id = ++DB.seq; const pay = { id, method, status: 'pending', details: {}, expires_at: null, paid_at: null, created_at: nowIso() };
    const ex = b.payments.find((y) => y.method === method && y.status === 'pending'); if (ex && method !== 'card') return J(bview(b));
    if (method === 'spei') { pay.details = { clabe: clabe(id), bank: 'STP (DEMO)', reference: rnd(7), beneficiary: DB.config.name, amount_cents: b.total_cents }; pay.expires_at = new Date(Date.now() + 864e5).toISOString(); }
    else if (method === 'oxxo') { pay.details = { reference: rnd(14), amount_cents: b.total_cents }; pay.expires_at = new Date(Date.now() + 48 * 36e5).toISOString(); }
    else if (method === 'crypto') { pay.details = { asset: 'USDT', network: 'TRON (TRC-20)', address: 'DEMO-' + Math.random().toString(16).slice(2, 12) + Math.random().toString(16).slice(2, 12), amount: ((b.currency === 'MXN' ? b.total_cents / 100 : b.charge_cents / 100 * b.fx_rate) / DB.config.stablecoinMxnRate).toFixed(2), rate_mxn: DB.config.stablecoinMxnRate, amount_cents: b.total_cents }; pay.expires_at = new Date(Date.now() + 30 * 6e4).toISOString(); }
    else if (method === 'card') {
      b.payments.push(pay);
      if (body.cardToken === 'tok_sandbox_ok') { pay.status = 'paid'; pay.paid_at = nowIso().slice(0, 19).replace('T', ' '); pay.details = { brand: 'visa', last4: '4242' }; b.status = 'paid'; return J(bview(b)); }
      if (body.cardToken === 'tok_sandbox_declined') { pay.status = 'failed'; return E(402, 'Tarjeta rechazada por el banco emisor (demo)', { booking: bview(b) }); }
      return E(400, 'Token de tarjeta inválido');
    } else return E(400, 'Método de pago inválido');
    b.payments.push(pay); return J(bview(b));
  }
  if ((r = p.match(/^\\/sandbox\\/confirm\\/([^/]+)$/)) && m === 'POST') {
    const b = access(r[1], q.get('email')); if (!b) return E(404, 'Reserva no encontrada');
    const pay = [...b.payments].reverse().find((y) => y.status === 'pending'); if (!pay) return E(409, 'No hay pago pendiente');
    pay.status = 'paid'; pay.paid_at = nowIso().slice(0, 19).replace('T', ' '); b.status = 'paid'; return J(bview(b));
  }
  if ((r = p.match(/^\\/bookings\\/([^/]+)$/))) { const b = access(r[1], q.get('email')); return b ? J(bview(b)) : E(404, 'Reserva no encontrada'); }
  return E(404, 'No disponible en la demostración');
};
`;

const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rumbo Maya · Traslados en la Península de Yucatán</title>
<meta name="claude:search" content="Demostración interactiva de una plataforma de traslados privados para la Península de Yucatán. El viajero elige origen y destino (aeropuerto de Cancún, Playa del Carmen, Tulum, Mérida y más), fecha y pasajeros, compara vehículos por precio fijo, reserva con vuelo y hotel, y recorre el pago con SPEI, tarjeta, OXXO o cripto. Estilo cálido en turquesa, arena y ámbar; similar a Welcome Pickups o Cancún Airport Transportation.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,500&display=swap">
<style>${css}</style>
</head>
<body>
<header class="site-header"><div class="wrap bar"><a class="brand" href="#/" id="brand">Rumbo Maya</a><nav id="nav" aria-label="Principal"></nav></div></header>
<div id="sandbox-banner" class="notice-bar" hidden></div>
<main id="app" class="wrap" aria-live="polite"></main>
<footer class="foot"><div class="wrap" id="footer"></div></footer>
<div id="toast" class="toast" role="status" hidden></div>
<script>
${shim}
${app}
</script>
</body>
</html>
`;
if (html.split('</script>').length !== 2) throw new Error('Hay un </script> inesperado dentro del código');
fs.mkdirSync('demo', { recursive: true });
fs.writeFileSync('demo/index.html', html);
console.log('demo/index.html', html.length, 'bytes');
