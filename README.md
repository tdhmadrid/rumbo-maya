# Rumbo Maya — traslados privados en la Península de Yucatán (MVP, etapa 1)

Marketplace de **traslados**: el cliente elige origen, destino, fecha y pasajeros; compara vehículos (sedán, SUV, van, minibús) a **precio fijo por vehículo**; reserva con vuelo y hotel; y paga por SPEI, tarjeta, OXXO o USDT. La plataforma cobra y se queda una comisión (15 % por defecto); el resto se deposita al transportista.

## Reglas del modelo
- Cada ruta (A ↔ B) tiene un precio por vehículo, **igual en ambos sentidos**.
- Viaje redondo = precio × 2. Cada ruta tiene un cupo de **unidades por día**.
- Comisión global `COMMISSION_BPS` (1500 = 15 %), ajustable por proveedor.
- USD y EUR: se convierten desde MXN con USD_MXN_RATE y EUR_MXN_RATE (valores de ejemplo 18 y 21, actualízalos) y suman un cargo FX_FEE_BPS (250 = 2.5 %). SPEI y OXXO solo cobran en MXN; con USD/EUR se paga con tarjeta o cripto. La comisión y el pago al proveedor se calculan siempre sobre el precio en MXN.
- Los precios del seed (`DEMO=1`) son **de ejemplo**.

## Arrancar
```bash
npm install
DEMO=1 npm start          # datos de ejemplo; admin: admin@rumbomaya.local (contraseña impresa al crear)
node --no-warnings test.js
```
Requiere Node 22.5+ (usa `node:sqlite`). Con Docker: `docker build -t rumbo-maya . && docker run -p 3000:3000 -v rm-data:/data -e SESSION_SECRET=... -e PAYMENTS_MODE=sandbox rumbo-maya`.

## Variables
`PORT`, `SESSION_SECRET` (obligatoria en live), `PAYMENTS_MODE=sandbox|live`, `DB_PATH`, `COMMISSION_BPS`, `STABLECOIN_MXN_RATE`, `BOOKING_HOLD_MINUTES`, `CRYPTO_HOLD_MINUTES`, `CONEKTA_PRIVATE_KEY`, `CONEKTA_WEBHOOK_KEY`, `CRYPTO_WEBHOOK_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

## Contacto
`site.json → contact` (email, phone, whatsapp) está vacío a propósito: complétalo con datos reales; el sitio solo muestra lo configurado.

## Pagos
- `sandbox`: simulado (tarjetas de prueba 4242… aprueba / 4000 0000 0000 0002 rechaza).
- `conekta`: escrito con la documentación pública, **sin probar contra la API real**. En live hay que tokenizar tarjetas con Conekta.js en `getCardToken()` (`public/app.js`).
- Cripto: webhook genérico firmado (`/api/webhooks/crypto`); falta conectar un procesador.

## Pendiente antes de operar
Cuenta de cliente, correos/WhatsApp de confirmación, facturación (CFDI), revisión legal (Ley Fintech / cobros por cuenta de terceros), términos y aviso de privacidad.

## Demo estática
`node build-demo.mjs` genera `demo/index.html` (API simulada en el navegador, sin servidor).
