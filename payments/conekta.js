// Adaptador Conekta (SPEI, tarjeta, OXXO). API v2.1.
// ⚠️ Escrito según la documentación pública, NO probado contra la API real todavía.
// Antes de salir a producción: pruébalo con llaves de prueba de Conekta y revisa
// https://developers.conekta.com (órdenes, métodos de pago y webhooks).
import { config } from '../config.js';

const BASE = 'https://api.conekta.io';

function headers() {
  return {
    Accept: 'application/vnd.conekta-v2.1.0+json',
    'Content-Type': 'application/json',
    Authorization: 'Basic ' + Buffer.from(config.conekta.privateKey + ':').toString('base64'),
    'Accept-Language': 'es',
  };
}

async function call(path, opts = {}) {
  const res = await fetch(BASE + path, { ...opts, headers: headers() });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.details?.[0]?.message || json?.message || `Conekta HTTP ${res.status}`;
    throw Object.assign(new Error(msg), { status: 502 });
  }
  return json;
}

export const conekta = {
  name: 'conekta',
  async createCharge({ method, booking, description, customer, cardToken }) {
    if (!config.conekta.privateKey) throw Object.assign(new Error('Conekta no está configurado'), { status: 503 });
    const paymentMethod =
      method === 'spei' ? { type: 'spei' }
      : method === 'oxxo' ? { type: 'oxxo_cash', expires_at: Math.floor(Date.now() / 1000) + 48 * 3600 }
      : method === 'card' ? { type: 'card', token_id: cardToken }
      : null;
    if (!paymentMethod) throw Object.assign(new Error('Método no soportado'), { status: 400 });

    const order = await call('/orders', {
      method: 'POST',
      body: JSON.stringify({
        currency: booking.currency || 'MXN',
        customer_info: { name: customer.name, email: customer.email, phone: customer.phone },
        line_items: [{ name: description, unit_price: booking.charge_cents ?? booking.total_cents, quantity: 1 }],
        metadata: { booking_code: booking.code },
        charges: [{ payment_method: paymentMethod }],
      }),
    });
    const charge = order.charges?.data?.[0];
    const pm = charge?.payment_method || {};
    const expires = pm.expires_at ? new Date(pm.expires_at * 1000).toISOString() : null;

    if (method === 'card') {
      const paid = order.payment_status === 'paid';
      return { status: paid ? 'paid' : 'failed', gatewayRef: order.id, details: { brand: pm.brand, last4: pm.last4, reason: paid ? undefined : charge?.failure_message } };
    }
    if (method === 'spei') {
      return { status: 'pending', gatewayRef: order.id, expiresAt: expires, details: { clabe: pm.clabe, bank: pm.bank || 'STP', reference: pm.reference, beneficiary: config.site.name, amount_cents: booking.total_cents } };
    }
    return { status: 'pending', gatewayRef: order.id, expiresAt: expires, details: { reference: pm.reference, amount_cents: booking.total_cents } };
  },

  // No confiamos en el cuerpo del webhook: consultamos la orden directo a Conekta.
  async isOrderPaid(orderId) {
    const order = await call(`/orders/${encodeURIComponent(orderId)}`);
    return order.payment_status === 'paid';
  },
};
