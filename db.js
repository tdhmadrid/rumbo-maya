import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { config } from './config.js';

export const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer','provider','admin')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS providers (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  business_name TEXT NOT NULL,
  description TEXT DEFAULT '',
  base_place TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','suspended')),
  commission_bps INTEGER,              -- null = usa la comisión por defecto
  payout_method TEXT DEFAULT '',       -- 'spei' | 'usdt'
  payout_account TEXT DEFAULT '',      -- CLABE o wallet
  payout_holder TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Una ruta es bidireccional: A→B cuesta lo mismo que B→A. El precio es por vehículo (un sentido).
CREATE TABLE IF NOT EXISTS routes (
  id INTEGER PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES providers(id),
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  vehicle TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  duration_min INTEGER NOT NULL DEFAULT 60,
  units_per_day INTEGER NOT NULL DEFAULT 3 CHECK (units_per_day > 0),
  includes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (origin <> destination),
  UNIQUE (provider_id, origin, destination, vehicle)
);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  route_id INTEGER NOT NULL REFERENCES routes(id),
  customer_id INTEGER REFERENCES users(id),
  from_place TEXT NOT NULL,
  to_place TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  passengers INTEGER NOT NULL CHECK (passengers > 0),
  round_trip INTEGER NOT NULL DEFAULT 0,
  return_date TEXT,
  return_time TEXT,
  flight TEXT DEFAULT '',
  pickup_note TEXT DEFAULT '',
  dropoff_note TEXT DEFAULT '',
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  total_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'MXN',
  fx_rate REAL NOT NULL DEFAULT 1,
  charge_cents INTEGER,
  commission_cents INTEGER NOT NULL,
  provider_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment','paid','cancelled','expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  method TEXT NOT NULL CHECK (method IN ('spei','card','oxxo','crypto')),
  gateway TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','expired')),
  gateway_ref TEXT,
  details TEXT NOT NULL DEFAULT '{}',
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT
);
CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES providers(id),
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT,
  reference TEXT
);
CREATE INDEX IF NOT EXISTS idx_routes_pair ON routes(origin, destination, status);
CREATE INDEX IF NOT EXISTS idx_bookings_route_date ON bookings(route_id, date);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
`);

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// ---------- contraseñas (scrypt, sin dependencias) ----------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [s, h] = stored.split(':');
  const hash = crypto.scryptSync(pw, Buffer.from(s, 'hex'), 64);
  return crypto.timingSafeEqual(hash, Buffer.from(h, 'hex'));
}

export function bookingCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let c = 'RM-';
  for (const b of crypto.randomBytes(6)) c += alphabet[b % alphabet.length];
  return c;
}
