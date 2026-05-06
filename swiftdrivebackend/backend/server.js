const path = require('path');

// Parent `swiftdrivebackend/.env` is the usual place for MONGO_URI; `backend/.env`
// overrides when present (`override: true` so local dev can win).
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '.env'), override: true });
const http = require('http');
const express = require('express');
const mainApp = require('./app');
const { handleStripeWebhook } = require('./src/controllers/payment.controller');
const connectDB = require('./src/config/database');
const { initializeSocket } = require('./src/config/socket');

const PORT = process.env.PORT || 6000;
// Listen on all interfaces so Android emulator (10.0.2.2), LAN devices, and Docker can reach the host.
// Use HOST=127.0.0.1 if you intentionally want local-only (breaks 10.0.2.2 unless you use adb reverse).
const HOST = process.env.HOST || '0.0.0.0';

// Connect to MongoDB
connectDB();

const app = express();
if (process.env.TRUST_PROXY !== 'false' && process.env.TRUST_PROXY !== '0') {
    const n = Number(process.env.TRUST_PROXY);
    app.set('trust proxy', Number.isFinite(n) && n >= 0 ? n : 1);
}
app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    handleStripeWebhook
);
app.use(mainApp);

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.IO
initializeSocket(server);

server.listen(PORT, HOST, () => {
    if (HOST === '0.0.0.0') {
        console.log(
            `✅ Server listening on ${HOST}:${PORT} (all interfaces — use http://127.0.0.1:${PORT} on this PC, or your LAN IP from a phone)`
        );
    } else {
        console.log(`✅ Server is running on http://${HOST}:${PORT}`);
    }
    console.log(`✅ Socket.IO is ready for connections`);
});