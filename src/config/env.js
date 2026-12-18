const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config();

function resolveJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  const dataDir = path.join(__dirname, '..', '..', 'data');
  const secretFile = path.join(dataDir, '.jwt_secret');
  fs.mkdirSync(dataDir, { recursive: true });
  if (fs.existsSync(secretFile)) {
    return fs.readFileSync(secretFile, 'utf8').trim();
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

module.exports = {
  PORT: Number(process.env.PORT) || 3000,
  JWT_SECRET: resolveJwtSecret(),
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  GOOGLE_CLIENT_ID: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  GOOGLE_CLIENT_SECRET: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  GOOGLE_CALLBACK_URL: (process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/api/auth/google/callback').trim(),
  NODE_ENV: process.env.NODE_ENV || 'development'
};
