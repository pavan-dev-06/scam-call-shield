const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const env = require('./src/config/env');
const store = require('./src/db/store');

const authRoutes = require('./src/routes/auth');
const dashboardRoutes = require('./src/routes/dashboard');
const callsRoutes = require('./src/routes/calls');
const contactsRoutes = require('./src/routes/contacts');
const settingsRoutes = require('./src/routes/settings');

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', storageMode: store.getMode() });
});
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/calls', callsRoutes);
app.use('/api/contacts', contactsRoutes);
app.use('/api/settings', settingsRoutes);

// Serve static frontend files preserving Google Stitch folder structure
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

// Default entry redirect
app.get('/', (req, res) => {
  res.redirect('/login/Login.html');
});

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  await store.initStore();
  return new Promise((resolve) => {
    const server = app.listen(env.PORT, () => {
      console.log(`Scam-Call Shield running at http://localhost:${env.PORT}`);
      resolve(server);
    });
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
