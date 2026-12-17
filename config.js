import fs from 'node:fs';

const site = JSON.parse(fs.readFileSync(new URL('./site.json', import.meta.url), 'utf8'));
const mode = process.env.PAYMENTS_MODE || 'sandbox'; // 'sandbox' | 'live'

if (mode === 'live' && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET es obligatorio con PAYMENTS_MODE=live');
}

export const config = {
  site,
  port: Number(process.env.PORT) || 3000,
  secret: process.env.SESSION_SECRET || 'dev-secret-cambiar-en-produccion',
  paymentsMode: mode,
  dbPath: process.env.DB_PATH || new URL('./data.sqlite', import.meta.url).pathname,
  // Comisión de la plataforma en puntos base (1500 = 15%). Cada proveedor puede tener la suya.
  defaultCommissionBps: Number(process.env.COMMISSION_BPS) || 1500,
  // Tipo de cambio MXN por 1 USDT/USDC. En sandbox es fijo; en live debe venir del procesador crypto.
  stablecoinMxnRate: Number(process.env.STABLECOIN_MXN_RATE) || 18,
  // Divisas: MXN por 1 USD / 1 EUR (actualizar a diario o conectar un proveedor de tipo de cambio) y cargo por conversión.
  fx: { USD: Number(process.env.USD_MXN_RATE) || 18, EUR: Number(process.env.EUR_MXN_RATE) || 21 },
  fxFeeBps: process.env.FX_FEE_BPS ? Number(process.env.FX_FEE_BPS) : 250,
  bookingHoldMinutes: Number(process.env.BOOKING_HOLD_MINUTES) || 24 * 60,
  cryptoHoldMinutes: Number(process.env.CRYPTO_HOLD_MINUTES) || 30,
  conekta: {
    privateKey: process.env.CONEKTA_PRIVATE_KEY || '',
    publicKey: process.env.CONEKTA_PUBLIC_KEY || '',
    webhookSecret: process.env.CONEKTA_WEBHOOK_SECRET || '',
  },
  cryptoWebhookSecret: process.env.CRYPTO_WEBHOOK_SECRET || '',
};
