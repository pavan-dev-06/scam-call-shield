const express = require('express');
const store = require('../db/store');
const { SAMPLE_SCENARIOS, analyzeTranscript } = require('../services/scamAnalyzer');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/samples', requireAuth, (req, res) => {
  res.json({ samples: SAMPLE_SCENARIOS });
});

router.post('/analyze', requireAuth, async (req, res) => {
  try {
    const {
      scenarioKey = 'custom',
      callerName = 'Unknown Caller',
      callerNumber = 'Unknown',
      title = '',
      transcript = '',
      language = 'en'
    } = req.body || {};

    const cleanTranscript = String(transcript).trim();
    if (cleanTranscript.length < 5) {
      return res.status(400).json({ error: 'Simulated transcript text is required for analysis.' });
    }

    const result = analyzeTranscript(cleanTranscript, language);
    const shouldSave = !req.user.settings || req.user.settings.saveCallHistory !== false;

    const payload = {
      userId: req.user.id,
      scenarioKey: String(scenarioKey || 'custom'),
      callerName: String(callerName || 'Unknown Caller').trim(),
      callerNumber: String(callerNumber || 'Unknown').trim(),
      title: String(title || callerName || 'Simulated Call').trim(),
      transcript: cleanTranscript,
      riskScore: result.riskScore,
      riskLevel: result.riskLevel,
      reason: result.reason,
      matchedKeywords: result.matchedKeywords,
      warning: result.warning,
      warnings: result.warnings,
      language: ['en', 'te', 'hi'].includes(language) ? language : 'en',
      analyzedAt: new Date().toISOString()
    };

    const saved = shouldSave
      ? await store.createCallAnalysis(payload)
      : { id: 'unsaved-' + Date.now(), ...payload };

    res.status(201).json({ record: saved, saved: shouldSave });
  } catch (err) {
    console.error('[Calls] Analyze error:', err);
    res.status(500).json({ error: 'Unable to analyze conversation.' });
  }
});

router.get('/', requireAuth, async (req, res) => {
  try {
    let calls = await store.listCallAnalyses(req.user.id);
    const risk = String(req.query.risk || '').trim().toUpperCase();
    const q = String(req.query.q || '').trim().toLowerCase();

    if (risk && risk !== 'ALL') {
      calls = calls.filter((c) => c.riskLevel === risk);
    }
    if (q) {
      calls = calls.filter((c) =>
        [c.callerNumber, c.callerName, c.title, c.reason, c.riskLevel]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    res.json({ calls });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load call history.' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const call = await store.findCallAnalysisById(req.user.id, req.params.id);
    if (!call) {
      return res.status(404).json({ error: 'Call record not found.' });
    }
    res.json({ call });
  } catch (err) {
    res.status(500).json({ error: 'Unable to load call record.' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const deleted = await store.deleteCallAnalysis(req.user.id, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Call record not found.' });
    }
    res.json({ message: 'Call record deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Unable to delete call record.' });
  }
});

router.delete('/', requireAuth, async (req, res) => {
  try {
    await store.clearCallAnalyses(req.user.id);
    res.json({ message: 'All call history cleared.' });
  } catch (err) {
    res.status(500).json({ error: 'Unable to clear call history.' });
  }
});

module.exports = router;
