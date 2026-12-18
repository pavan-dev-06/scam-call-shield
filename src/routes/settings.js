const express = require('express');
const bcrypt = require('bcryptjs');
const store = require('../db/store');
const { requireAuth, sanitizeUser } = require('../middleware/auth');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const cleanName = String((req.body && req.body.name) || '').trim();
    const cleanEmail = String((req.body && req.body.email) || '').trim().toLowerCase();

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (cleanEmail !== req.user.email.toLowerCase()) {
      const existing = await store.findUserByEmail(cleanEmail);
      if (existing && existing.id !== req.user.id) {
        return res.status(409).json({ error: 'That email address is already in use.' });
      }
    }

    const updated = await store.updateUser(req.user.id, {
      name: cleanName,
      email: cleanEmail
    });

    res.json({ user: sanitizeUser(updated), message: 'Profile updated.' });
  } catch (err) {
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

router.put('/password', requireAuth, async (req, res) => {
  try {
    const { currentPassword = '', newPassword = '', confirmNewPassword = '' } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new passwords are required.' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({ error: 'New password and confirmation do not match.' });
    }

    const matches = await bcrypt.compare(String(currentPassword), req.user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    await store.updateUser(req.user.id, { passwordHash });

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Unable to change password.' });
  }
});

router.put('/preferences', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const patch = {};
    if (typeof body.highRiskAlerts === 'boolean') patch.highRiskAlerts = body.highRiskAlerts;
    if (typeof body.autoAlertContacts === 'boolean') patch.autoAlertContacts = body.autoAlertContacts;
    if (typeof body.saveCallHistory === 'boolean') patch.saveCallHistory = body.saveCallHistory;
    if (['en', 'te', 'hi'].includes(body.preferredLanguage)) patch.preferredLanguage = body.preferredLanguage;

    const updated = await store.updateUser(req.user.id, { settings: patch });
    res.json({ user: sanitizeUser(updated), message: 'Preferences saved.' });
  } catch (err) {
    res.status(500).json({ error: 'Unable to save preferences.' });
  }
});

router.post('/terms', requireAuth, async (req, res) => {
  try {
    const termsVersion = String((req.body && req.body.termsVersion) || '1.0');
    const acceptedAt = (req.body && req.body.acceptedAt) || new Date().toISOString();

    await store.updateUser(req.user.id, {
      termsAccepted: true,
      termsVersion,
      termsAcceptedAt: acceptedAt
    });
    await store.recordTermsAcceptance({
      userId: req.user.id,
      termsVersion,
      acceptedAt
    });

    res.json({ message: 'Terms acceptance saved.', termsVersion, acceptedAt });
  } catch (err) {
    res.status(500).json({ error: 'Unable to record terms acceptance.' });
  }
});

module.exports = router;
