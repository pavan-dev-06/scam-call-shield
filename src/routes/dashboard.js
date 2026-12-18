const express = require('express');
const store = require('../db/store');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const calls = await store.listCallAnalyses(req.user.id);
    const stats = {
      totalAnalyzed: calls.length,
      safeCalls: calls.filter((c) => c.riskLevel === 'SAFE').length,
      suspiciousCalls: calls.filter((c) => c.riskLevel === 'SUSPICIOUS').length,
      highRiskAlerts: calls.filter((c) => c.riskLevel === 'HIGH RISK').length
    };
    const recentActivity = calls.slice(0, 3);
    res.json({ stats, recentActivity });
  } catch (err) {
    console.error('[Dashboard] Error:', err);
    res.status(500).json({ error: 'Unable to load dashboard data.' });
  }
});

module.exports = router;
