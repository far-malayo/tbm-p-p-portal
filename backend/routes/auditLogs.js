const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const AuditLogService = require('../services/auditLog');

// Get audit logs
router.get('/', auth, async (req, res) => {
  try {
    const logs = await AuditLogService.getLogs();
    res.json({ logs });
  } catch (err) {
    console.error('Error fetching audit logs:', err);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

module.exports = router;
