const jwt = require('jsonwebtoken');
const env = require('../config/env');
const store = require('../db/store');

const COOKIE_NAME = 'scs_token';

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

function signAuthToken(userId, rememberMe = false) {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, {
    expiresIn: rememberMe ? '30d' : '1d'
  });
}

function setAuthCookie(res, token, rememberMe = false) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000,
    path: '/'
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies && req.cookies[COOKIE_NAME];
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await store.findUserById(payload.sub);
    if (!user) {
      clearAuthCookie(res);
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    req.user = user;
    next();
  } catch (err) {
    clearAuthCookie(res);
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }
}

module.exports = {
  COOKIE_NAME,
  sanitizeUser,
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth
};
