import { config } from '../config.js';
import { sandbox } from './sandbox.js';
import { conekta } from './conekta.js';
import { db, tx } from '../db.js';

export const METHODS = [
  { id: 'spei', name: 'Transferencia SPEI', note: 'Desde cualquier banco mexicano, 24/7', emoji: '🏦' },
  { id: 'card', name: 'Tarjeta de crédito o débito', note: 'Visa, Mastercard, Amex', emoji: '💳' },
  { id: 'oxxo', name: 'Efectivo en OXXO', note: 'Paga con una referencia', emoji: '🏪' },
  { id: 'crypto', name: 'Criptomonedas', note: 'USDT (TRC-20)', emoji: '🪙' },
];

function gatewayFor(method) {
  if (config.paymentsMode === 'sandbox') return sandbox;
  if (method === 'crypto') {
    // Conecta aquí tu procesador crypto (ver README). Hasta entonces, no se ofrece en modo live.
    throw Object.assign(new Error('Pagos con crypto aún no configurados'), { status: 503 });
  }
  return conekta;
}

export async function createCharge(args) {
  return gatewayFor(args.method).createCharge(args);
}

export function isOrderPaid(gateway, ref) {
  if (gateway === 'conekta') return conekta.isOrderPaid(ref);
  return Promise.resolve(false);
}

// Marca un pago como pagado, confirma la reserva y deja el cobro al proveedor en la cola de pagos.
// Idempotente: se puede llamar varias veces (webhooks repetidos).
export function markPaid(paymentId) {
  return tx(() => {
    const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
    if (!p) throw Object.assign(new Error('Pago no encontrado'), { status: 404 });
    if (p.status === 'paid') return { already: true };
    const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(p.booking_id);
    if (b.status === 'cancelled') throw Object.assign(new Error('Reserva cancelada'), { status: 409 });
    db.prepare("UPDATE payments SET status='paid', paid_at=datetime('now') WHERE id=?").run(p.id);
    db.prepare("UPDATE bookings SET status='paid' WHERE id=?").run(b.id);
    const route = db.prepare('SELECT provider_id FROM routes WHERE id=?').get(b.route_id);
    db.prepare('INSERT OR IGNORE INTO payouts (provider_id, booking_id, amount_cents) VALUES (?,?,?)')
      .run(route.provider_id, b.id, b.provider_cents);
    return { already: false, bookingId: b.id };
  });
}
