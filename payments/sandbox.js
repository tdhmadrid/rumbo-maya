// Pasarela simulada para desarrollo. No mueve dinero real.
import crypto from 'node:crypto';
import { config } from '../config.js';

// CLABE de 18 dígitos con dígito verificador válido (pesos 3,7,1).
function clabe(seed) {
  let base = '646180' + String(seed).padStart(11, '0').slice(-11); // 17 dígitos
  const w = [3, 7, 1];
  const sum = [...base].reduce((a, d, i) => a + ((Number(d) * w[i % 3]) % 10), 0);
  return base + ((10 - (sum % 10)) % 10);
}
const digits = (n) => [...crypto.randomBytes(n)].map((b) => b % 10).join('');
const inMinutes = (m) => new Date(Date.now() + m * 60000).toISOString();

export const sandbox = {
  name: 'sandbox',
  async createCharge({ method, booking, cardToken }) {
    const amount = booking.total_cents;
    const id = `sbx_${crypto.randomBytes(6).toString('hex')}`;
    if (method === 'spei') {
      return {
        status: 'pending', gatewayRef: id, expiresAt: inMinutes(config.bookingHoldMinutes),
        details: { clabe: clabe(booking.id), bank: 'STP (SANDBOX)', reference: digits(7), beneficiary: config.site.name, amount_cents: amount },
      };
    }
    if (method === 'oxxo') {
      return {
        status: 'pending', gatewayRef: id, expiresAt: inMinutes(48 * 60),
        details: { reference: digits(14), amount_cents: amount },
      };
    }
    if (method === 'card') {
      if (cardToken === 'tok_sandbox_ok') return { status: 'paid', gatewayRef: id, details: { brand: 'visa', last4: '4242' } };
      if (cardToken === 'tok_sandbox_declined') return { status: 'failed', gatewayRef: id, details: { reason: 'Tarjeta rechazada por el banco emisor (sandbox)' } };
      throw Object.assign(new Error('Token de tarjeta inválido'), { status: 400 });
    }
    if (method === 'crypto') {
      const asset = 'USDT';
      const mxnEq = booking.currency && booking.currency !== 'MXN' ? (booking.charge_cents / 100) * booking.fx_rate : amount / 100;
      const usdt = (mxnEq / config.stablecoinMxnRate).toFixed(2);
      return {
        status: 'pending', gatewayRef: id, expiresAt: inMinutes(config.cryptoHoldMinutes),
        details: {
          asset, network: 'TRON (TRC-20)', address: `SANDBOX-${crypto.randomBytes(10).toString('hex')}`,
          amount: usdt, rate_mxn: config.stablecoinMxnRate, amount_cents: amount,
        },
      };
    }
    throw Object.assign(new Error('Método no soportado'), { status: 400 });
  },
};
