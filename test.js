// Prueba de punta a punta contra una base de datos temporal. Ejecuta: npm test
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-'));
process.env.DB_PATH = path.join(tmp, 't.sqlite');
process.env.DEMO = '1';
process.env.ADMIN_EMAIL = 'admin@test.local';
process.env.ADMIN_PASSWORD = 'admin-test-123';

const { test, before, after } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const { app } = await import('./server.js');
const { seed } = await import('./seed.js');
await seed();

let server, base;
before(() => new Promise((r) => { server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }); }));
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: res.status, data: await res.json().catch(() => null) };
  };
}
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const guest = { name: 'Ana Pérez', email: 'ana@example.com', phone: '+52 998 123 4567' };
const trip = (routeId, extra = {}) => ({ routeId, from: 'cun', to: 'playa', date: day(7), time: '14:30', passengers: 2, flight: 'AM 123', pickupNote: 'Hotel Demo', ...guest, ...extra });

test('config y búsqueda: bidireccional, capacidad de pasajeros y orden por precio', async () => {
  const c = client();
  const cfg = (await c('GET', '/api/config')).data;
  assert.equal(cfg.mode, 'sandbox');
  assert.deepEqual(cfg.contact, {}, 'sin contacto configurado no se expone ninguno');
  const ida = (await c('GET', '/api/search?from=cun&to=playa&pax=2')).data;
  const vuelta = (await c('GET', '/api/search?from=playa&to=cun&pax=2')).data;
  assert.ok(ida.length >= 3);
  assert.deepEqual(ida.map((r) => r.id), vuelta.map((r) => r.id), 'misma oferta en ambos sentidos');
  assert.deepEqual(ida.map((r) => r.price_cents), [...ida.map((r) => r.price_cents)].sort((a, b) => a - b));
  const seis = (await c('GET', '/api/search?from=cun&to=playa&pax=6')).data;
  assert.ok(seis.length >= 1 && seis.every((r) => ['van', 'minibus'].includes(r.vehicle)), 'solo vehículos con capacidad');
  assert.equal((await c('GET', '/api/search?from=cun&to=cun')).status, 400);
  const pop = (await c('GET', '/api/routes/popular')).data;
  assert.ok(pop.length >= 3 && pop[0].from_cents > 0);
});

test('reserva SPEI ida y vuelta: total x2, comisión, pago y depósito al proveedor', async () => {
  const c = client();
  const r = (await c('GET', '/api/search?from=cun&to=playa&pax=2')).data[0];
  const bk = await c('POST', '/api/bookings', trip(r.id, { roundTrip: true, returnDate: day(14), returnTime: '10:00' }));
  assert.equal(bk.status, 201);
  const code = bk.data.code;

  assert.equal((await c('GET', `/api/bookings/${code}?email=otro@example.com`)).status, 404, 'otro correo no ve la reserva');
  const pay = await c('POST', `/api/bookings/${code}/pay`, { method: 'spei', email: guest.email });
  assert.equal(pay.status, 200);
  assert.equal(pay.data.total_cents, r.price_cents * 2, 'ida y vuelta = 2 sentidos');
  assert.equal(pay.data.round_trip, true);
  assert.match(pay.data.payments[0].details.clabe, /^\d{18}$/);
  assert.equal((await c('POST', `/api/bookings/${code}/pay`, { method: 'spei', email: guest.email })).data.payments.length, 1, 'idempotente');

  assert.equal((await c('POST', `/api/sandbox/confirm/${code}?email=${guest.email}`, {})).data.status, 'paid');
  assert.equal((await c('POST', `/api/bookings/${code}/pay`, { method: 'oxxo', email: guest.email })).status, 409, 'no se paga dos veces');

  const a = client();
  assert.equal((await a('POST', '/api/auth/login', { email: 'admin@test.local', password: 'admin-test-123' })).status, 200);
  const s = (await a('GET', '/api/admin/summary')).data;
  assert.equal(s.commission_cents, Math.round(r.price_cents * 2 * 0.15));
  const po = (await a('GET', '/api/admin/payouts')).data.find((x) => x.code === code);
  assert.equal(po.amount_cents, r.price_cents * 2 - s.commission_cents);
  assert.equal((await a('POST', `/api/admin/payouts/${po.id}/paid`, { reference: 'TEST123' })).status, 200);
});

test('tarjeta: rechazo y aprobación; crypto: monto en USDT', async () => {
  const c = client();
  const r = (await c('GET', '/api/search?from=cun&to=cancun-hotelera&pax=1')).data[0];
  const code = (await c('POST', '/api/bookings', trip(r.id, { from: 'cun', to: 'cancun-hotelera', passengers: 1 }))).data.code;
  assert.equal((await c('POST', `/api/bookings/${code}/pay`, { method: 'card', cardToken: 'tok_sandbox_declined', email: guest.email })).status, 402);
  assert.equal((await c('POST', `/api/bookings/${code}/pay`, { method: 'card', cardToken: 'cualquiera', email: guest.email })).status, 400);
  const cr = await c('POST', `/api/bookings/${code}/pay`, { method: 'crypto', email: guest.email });
  assert.equal(cr.data.payments[0].details.amount, (r.price_cents / 100 / 18).toFixed(2));
  assert.equal((await c('POST', `/api/bookings/${code}/pay`, { method: 'card', cardToken: 'tok_sandbox_ok', email: guest.email })).data.status, 'paid');
});

test('cupo de unidades por día: se agota y se libera otro día', async () => {
  const c = client();
  const list = (await c('GET', '/api/search?from=cun&to=akumal&pax=2')).data;
  const r = list[0]; assert.equal(r.units_per_day, 2);
  const date = day(30);
  for (let i = 0; i < 2; i++) assert.equal((await c('POST', '/api/bookings', trip(r.id, { to: 'akumal', date }))).status, 201);
  assert.equal((await c('POST', '/api/bookings', trip(r.id, { to: 'akumal', date }))).status, 409, 'sin unidades');
  assert.equal((await c('GET', `/api/search?from=cun&to=akumal&pax=2&date=${date}`)).data[0].available, false);
  assert.equal((await c('GET', `/api/search?from=cun&to=akumal&pax=2&date=${day(31)}`)).data[0].available, true);
});

test('validaciones: fecha, hora, pasajeros, regreso, CSRF y rutas protegidas', async () => {
  const c = client();
  const r = (await c('GET', '/api/search?from=cun&to=playa&pax=1')).data[0];
  assert.equal((await c('POST', '/api/bookings', trip(r.id, { date: '2020-01-01' }))).status, 400);
  assert.equal((await c('POST', '/api/bookings', trip(r.id, { time: '25:99' }))).status, 400);
  assert.equal((await c('POST', '/api/bookings', trip(r.id, { passengers: 20 }))).status, 409, 'capacidad del vehículo');
  assert.equal((await c('POST', '/api/bookings', trip(r.id, { roundTrip: true, returnDate: day(3), returnTime: '10:00' }))).status, 400, 'regreso antes de la ida');
  assert.equal((await c('POST', '/api/bookings', trip(r.id, { from: 'tulum', to: 'merida' }))).status, 404, 'ruta que no es la del proveedor');
  assert.equal((await c('POST', '/api/bookings', trip(r.id, { email: 'mal' }))).status, 400);
  const form = await fetch(base + '/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'a=1' });
  assert.equal(form.status, 415);
  assert.equal((await c('GET', '/api/admin/summary')).status, 401);
  assert.equal((await c('GET', '/api/provider/me')).status, 401);
  assert.equal((await c('POST', '/api/sandbox/confirm/RM-NOEXISTE', {})).status, 404);
});

test('proveedor nuevo: sus rutas se publican tras aprobación; comisión propia; ve datos de despacho', async () => {
  const p = client();
  const reg = await p('POST', '/api/auth/register', { name: 'Luis', email: 'luis@example.com', phone: '9981234567', password: 'secreta1234', role: 'provider', businessName: 'Luis Transportes', basePlace: 'tulum' });
  assert.equal(reg.status, 201);
  const mk = await p('POST', '/api/provider/routes', { origin: 'tulum', destination: 'bacalar', vehicle: 'van', price_mxn: 2500, duration_min: 120, units_per_day: 2, includes: 'Agua' });
  assert.equal(mk.status, 201);
  assert.equal((await p('POST', '/api/provider/routes', { origin: 'bacalar', destination: 'tulum', vehicle: 'van', price_mxn: 2600, duration_min: 120, units_per_day: 2 })).status, 409, 'duplicada en sentido inverso');
  assert.equal((await p('POST', '/api/provider/routes', { origin: 'tulum', destination: 'tulum', vehicle: 'van', price_mxn: 2600, duration_min: 120, units_per_day: 2 })).status, 400);
  assert.equal((await p('GET', '/api/search?from=tulum&to=bacalar&pax=2')).data.length, 0, 'oculta mientras está en revisión');
  assert.equal((await p('PUT', '/api/provider/me', { payout_method: 'spei', payout_account: '123' })).status, 400, 'CLABE inválida');

  const a = client();
  await a('POST', '/api/auth/login', { email: 'admin@test.local', password: 'admin-test-123' });
  const prov = (await a('GET', '/api/admin/providers')).data.find((x) => x.business_name === 'Luis Transportes');
  assert.equal((await a('POST', `/api/admin/providers/${prov.id}`, { status: 'approved', commission_bps: 1000 })).status, 200);
  const found = (await p('GET', '/api/search?from=bacalar&to=tulum&pax=2')).data;
  assert.equal(found.length, 1);

  const code = (await p('POST', '/api/bookings', { routeId: mk.data.id, from: 'bacalar', to: 'tulum', date: day(5), time: '09:15', passengers: 4, flight: '', pickupNote: 'Hotel Laguna', ...guest })).data.code;
  await p('POST', `/api/bookings/${code}/pay`, { method: 'spei', email: guest.email });
  await p('POST', `/api/sandbox/confirm/${code}?email=${guest.email}`, {});
  const me = (await p('GET', '/api/provider/me')).data;
  assert.equal(me.balance.pending, 225000, 'MXN 2,500 menos 10 % de comisión propia');
  const trips = (await p('GET', '/api/provider/bookings')).data;
  assert.equal(trips.length, 1);
  assert.equal(trips[0].pickup_note, 'Hotel Laguna'); assert.equal(trips[0].time, '09:15'); assert.equal(trips[0].passengers, 4);
});

test('divisas: USD/EUR con 2.5 % de cargo, SPEI/OXXO solo en MXN, comisión sobre MXN', async () => {
  const c = client();
  const cfg = (await c('GET', '/api/config')).data;
  assert.equal(cfg.fxFeeBps, 250);
  const r = (await c('GET', '/api/search?from=cun&to=playa&pax=2')).data[0];
  const usd = (await c('POST', '/api/bookings', trip(r.id, { currency: 'USD' }))).data.code;
  const b = (await c('GET', `/api/bookings/${usd}?email=${guest.email}`)).data;
  assert.equal(b.currency, 'USD');
  assert.equal(b.total_cents, r.price_cents, 'el total base sigue en MXN');
  assert.equal(b.charge_cents, Math.round((r.price_cents / cfg.currencies.USD.rate) * 1.025));
  assert.equal((await c('POST', `/api/bookings/${usd}/pay`, { method: 'spei', email: guest.email })).status, 400);
  assert.equal((await c('POST', `/api/bookings/${usd}/pay`, { method: 'card', cardToken: 'tok_sandbox_ok', email: guest.email })).status, 200);
  const eur = (await c('POST', '/api/bookings', trip(r.id, { currency: 'EUR', date: day(9), roundTrip: true, returnDate: day(12), returnTime: '10:00' }))).data.code;
  const be = (await c('GET', `/api/bookings/${eur}?email=${guest.email}`)).data;
  assert.equal(be.charge_cents, Math.round(((r.price_cents * 2) / cfg.currencies.EUR.rate) * 1.025));
  const mx = (await c('POST', '/api/bookings', trip(r.id, { date: day(11) }))).data.code;
  const bm = (await c('GET', `/api/bookings/${mx}?email=${guest.email}`)).data;
  assert.equal(bm.currency, 'MXN'); assert.equal(bm.charge_cents, bm.total_cents);
});
