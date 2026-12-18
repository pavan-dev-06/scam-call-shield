const express = require('express');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const store = require('../db/store');
const { SAMPLE_SCENARIOS, analyzeTranscript } = require('../services/scamAnalyzer');
const {
  sanitizeUser,
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth
} = require('../middleware/auth');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function seedStarterData(userId) {
  const now = Date.now();
  const offsetsMin = [25, 190, 620, 1440];

  for (let i = 0; i < SAMPLE_SCENARIOS.length; i++) {
    const sample = SAMPLE_SCENARIOS[i];
    const analysis = analyzeTranscript(sample.transcript, 'en');
    await store.createCallAnalysis({
      userId,
      scenarioKey: sample.key,
      callerName: sample.callerName,
      callerNumber: sample.callerNumber,
      title: sample.title,
      transcript: sample.transcript,
      riskScore: analysis.riskScore,
      riskLevel: analysis.riskLevel,
      reason: analysis.reason,
      matchedKeywords: analysis.matchedKeywords,
      warning: analysis.warning,
      warnings: analysis.warnings,
      language: 'en',
      analyzedAt: new Date(now - offsetsMin[i] * 60 * 1000).toISOString()
    });
  }

  await store.createTrustedContact({
    userId,
    name: 'Priya Sharma',
    relationship: 'Daughter',
    phone: '+91 98490 21456',
    isTrusted: true
  });
  await store.createTrustedContact({
    userId,
    name: 'Arjun Kulkarni',
    relationship: 'Son',
    phone: '+91 91234 78901',
    isTrusted: true
  });
}

router.get('/providers', (req, res) => {
  const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  res.json({
    googleEnabled,
    googleAuthUrl: googleEnabled ? '/api/auth/google' : null
  });
});

router.post('/register', async (req, res) => {
  try {
    const {
      name = '',
      email = '',
      phone = '',
      password = '',
      confirmPassword = '',
      termsAccepted = false,
      termsVersion = '1.0',
      termsAcceptedAt
    } = req.body || {};

    const cleanName = String(name).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = String(phone).trim();
    const digits = cleanPhone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (digits.length < 10) {
      return res.status(400).json({ error: 'Mobile number must contain at least 10 digits.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Password and confirm password do not match.' });
    }
    if (termsAccepted !== true) {
      return res.status(400).json({ error: 'You must accept the Terms and Conditions and Privacy Policy.' });
    }

    const existing = await store.findUserByEmail(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const acceptedTimestamp = termsAcceptedAt || new Date().toISOString();

    const user = await store.createUser({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      passwordHash,
      termsAccepted: true,
      termsVersion: String(termsVersion || '1.0'),
      termsAcceptedAt: acceptedTimestamp
    });

    await store.recordTermsAcceptance({
      userId: user.id,
      termsVersion: String(termsVersion || '1.0'),
      acceptedAt: acceptedTimestamp
    });

    await seedStarterData(user.id);

    const token = signAuthToken(user.id, false);
    setAuthCookie(res, token, false);

    return res.status(201).json({
      message: 'Account created successfully.',
      user: sanitizeUser(user)
    });
  } catch (err) {
    console.error('[Auth] Register error:', err);
    return res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email = '', password = '', rememberMe = false } = req.body || {};
    const cleanEmail = String(email).trim().toLowerCase();

    if (!EMAIL_RE.test(cleanEmail) || !password) {
      return res.status(400).json({ error: 'Please enter a valid email and password.' });
    }

    const user = await store.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const matches = await bcrypt.compare(String(password), user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken(user.id, Boolean(rememberMe));
    setAuthCookie(res, token, Boolean(rememberMe));

    return res.json({
      message: 'Login successful.',
      user: sanitizeUser(user)
    });
  } catch (err) {
    console.error('[Auth] Login error:', err);
    return res.status(500).json({ error: 'Unable to log in right now.' });
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logged out successfully.' });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

router.post('/forgot-password', async (req, res) => {
  try {
    const cleanEmail = String((req.body && req.body.email) || '').trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    await store.logPasswordReset(cleanEmail);
    return res.json({
      message: 'Password reset simulation recorded for ' + cleanEmail + '. In production, a reset link would be emailed.'
    });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

module.exports = router;
