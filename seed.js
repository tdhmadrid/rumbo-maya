import crypto from 'node:crypto';
import { db, hashPassword, tx } from './db.js';

const DEMO_PASSWORD = 'demo12345';

export async function seed() {
  // Admin: se crea solo si no existe ninguno.
  if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) {
    const email = (process.env.ADMIN_EMAIL || 'admin@rumbomaya.local').toLowerCase();
    const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    db.prepare("INSERT INTO users (email,name,password_hash,role) VALUES (?,?,?,'admin')").run(email, 'Administrador', hashPassword(password));
    console.log(`\n  Admin creado → ${email}  /  ${password}${process.env.ADMIN_PASSWORD ? '' : '   (guárdala, no se vuelve a mostrar)'}\n`);
  }
  if (process.env.DEMO !== '1' || db.prepare('SELECT 1 FROM routes LIMIT 1').get()) return;

  // Precios de EJEMPLO (MXN por vehículo, un sentido). No son tarifas reales.
  const providers = [
    { email: 'caribe@demo.local', name: 'Demo Caribe', biz: 'DEMO · Caribe Transfers', place: 'cun' },
    { email: 'peninsular@demo.local', name: 'Demo Peninsular', biz: 'DEMO · Ruta Peninsular', place: 'merida' },
    { email: 'riviera@demo.local', name: 'Demo Riviera', biz: 'DEMO · Riviera Van', place: 'playa' },
  ];
  // [proveedor, origen, destino, vehículo, precio, minutos, unidades/día, incluye]
  const routes = [
    [0, 'cun', 'cancun-hotelera', 'sedan', 650, 25, 4, 'Seguimiento de vuelo, agua, espera de 60 min'],
    [0, 'cun', 'cancun-hotelera', 'van', 850, 25, 3, 'Seguimiento de vuelo, agua, espera de 60 min'],
    [2, 'cun', 'cancun-hotelera', 'suv', 780, 25, 2, 'Seguimiento de vuelo, agua'],
    [0, 'cun', 'playa', 'sedan', 1350, 70, 4, 'Seguimiento de vuelo, agua, espera de 60 min'],
    [0, 'cun', 'playa', 'van', 1750, 70, 3, 'Seguimiento de vuelo, agua, espera de 60 min'],
    [2, 'cun', 'playa', 'suv', 1500, 70, 3, 'Seguimiento de vuelo, agua, asiento para niños bajo solicitud'],
    [2, 'cun', 'playa', 'minibus', 3200, 70, 2, 'Seguimiento de vuelo, agua'],
    [0, 'cun', 'tulum', 'sedan', 2300, 105, 3, 'Seguimiento de vuelo, agua'],
    [2, 'cun', 'tulum', 'van', 2900, 105, 3, 'Seguimiento de vuelo, agua, espera de 60 min'],
    [2, 'cun', 'akumal', 'suv', 1950, 90, 2, 'Seguimiento de vuelo, agua'],
    [0, 'cun', 'puerto-morelos', 'sedan', 900, 35, 3, 'Seguimiento de vuelo, agua'],
    [0, 'cun', 'puerto-juarez', 'sedan', 700, 30, 3, 'Seguimiento de vuelo'],
    [1, 'cun', 'chiquila', 'van', 3400, 150, 2, 'Seguimiento de vuelo, agua, llegada a tiempo para el ferry'],
    [1, 'cun', 'valladolid', 'van', 3300, 120, 2, 'Seguimiento de vuelo, agua'],
    [1, 'cun', 'chichen', 'van', 3600, 140, 2, 'Seguimiento de vuelo, agua'],
    [1, 'cun', 'merida', 'van', 5200, 270, 2, 'Seguimiento de vuelo, agua, parada de descanso'],
    [2, 'playa', 'tulum', 'sedan', 1100, 55, 4, 'Agua'],
    [2, 'playa', 'tulum', 'van', 1500, 55, 3, 'Agua'],
    [2, 'playa', 'akumal', 'sedan', 700, 30, 3, 'Agua'],
    [0, 'tqo', 'tulum', 'sedan', 700, 25, 3, 'Seguimiento de vuelo, agua'],
    [0, 'tqo', 'playa', 'suv', 1750, 60, 2, 'Seguimiento de vuelo, agua'],
    [0, 'tqo', 'bacalar', 'van', 3900, 150, 2, 'Seguimiento de vuelo, agua'],
    [1, 'mid', 'merida', 'sedan', 550, 25, 4, 'Seguimiento de vuelo, agua'],
    [1, 'mid', 'chichen', 'van', 3200, 130, 2, 'Seguimiento de vuelo, agua'],
    [1, 'valladolid', 'chichen', 'sedan', 900, 40, 3, 'Espera de 3 horas en la zona arqueológica'],
    [1, 'cancun-centro', 'cancun-hotelera', 'sedan', 400, 20, 4, ''],
  ];

  tx(() => {
    const ids = providers.map((p) => {
      const u = db.prepare("INSERT INTO users (email,name,phone,password_hash,role) VALUES (?,?,?,?,'provider')").run(p.email, p.name, '', hashPassword(DEMO_PASSWORD));
      const r = db.prepare("INSERT INTO providers (user_id,business_name,description,base_place,status) VALUES (?,?,?,?,'approved')")
        .run(u.lastInsertRowid, p.biz, 'Proveedor de demostración', p.place);
      return Number(r.lastInsertRowid);
    });
    for (const [pi, o, d, v, price, min, units, inc] of routes) {
      db.prepare('INSERT INTO routes (provider_id,origin,destination,vehicle,price_cents,duration_min,units_per_day,includes) VALUES (?,?,?,?,?,?,?,?)')
        .run(ids[pi], o, d, v, price * 100, min, units, inc);
    }
  });
  console.log(`  Datos demo cargados (precios de ejemplo). Proveedores demo: caribe@demo.local / peninsular@demo.local / riviera@demo.local  (contraseña: ${DEMO_PASSWORD})\n`);
}
