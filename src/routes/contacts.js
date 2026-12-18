const express = require('express');
const store = require('../db/store');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const contacts = await store.listTrustedContacts(req.user.id);
    res.json({ contacts });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load trusted contacts.' });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const { name = '', phone = '', relationship = 'Family Member', isTrusted = true } = req.body || {};
    const cleanName = String(name).trim();
    const cleanPhone = String(phone).trim();
    const digits = cleanPhone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Contact name must be at least 2 characters.' });
    }
    if (digits.length < 10) {
      return res.status(400).json({ error: 'Phone number must contain at least 10 digits.' });
    }

    const contact = await store.createTrustedContact({
      userId: req.user.id,
      name: cleanName,
      phone: cleanPhone,
      relationship: String(relationship || 'Family Member').trim() || 'Family Member',
      isTrusted: Boolean(isTrusted)
    });

    res.status(201).json({ contact });
  } catch (err) {
    res.status(500).json({ error: 'Unable to add trusted contact.' });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const { name = '', phone = '', relationship = 'Family Member', isTrusted = true } = req.body || {};
    const cleanName = String(name).trim();
    const cleanPhone = String(phone).trim();
    const digits = cleanPhone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Contact name must be at least 2 characters.' });
    }
    if (digits.length < 10) {
      return res.status(400).json({ error: 'Phone number must contain at least 10 digits.' });
    }

    const updated = await store.updateTrustedContact(req.user.id, req.params.id, {
      name: cleanName,
      phone: cleanPhone,
      relationship: String(relationship || 'Family Member').trim() || 'Family Member',
      isTrusted: Boolean(isTrusted)
    });

    if (!updated) {
      return res.status(404).json({ error: 'Trusted contact not found.' });
    }

    res.json({ contact: updated });
  } catch (err) {
    res.status(500).json({ error: 'Unable to update contact.' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const deleted = await store.deleteTrustedContact(req.user.id, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Trusted contact not found.' });
    }
    res.json({ message: 'Contact deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Unable to delete contact.' });
  }
});

router.post('/:id/simulate-alert', requireAuth, async (req, res) => {
  try {
    const now = new Date().toISOString();
    const updated = await store.updateTrustedContact(req.user.id, req.params.id, {
      lastAlertSimulatedAt: now
    });
    if (!updated) {
      return res.status(404).json({ error: 'Trusted contact not found.' });
    }
    res.json({
      simulated: true,
      contact: updated,
      message: 'Simulated Family Alert sent to ' + updated.name + ' (' + updated.phone + '). Demo mode only — no real SMS or call was placed.'
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to simulate alert.' });
  }
});

module.exports = router;
