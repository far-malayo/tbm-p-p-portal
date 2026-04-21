const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const AuditLogService = require('../services/auditLog');

function requireSuperadmin(req, res) {
  if (!req.user || req.user.role !== 'superadmin') {
    res.status(403).json({ error: 'Forbidden. Only superadmins can access audit logs.' });
    return false;
  }

  return true;
}

function toCsvSafe(value) {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function buildAuditCsv(logs) {
  const headers = [
    'id',
    'created_at',
    'admin_id',
    'admin_name',
    'admin_email',
    'action',
    'entity_type',
    'entity_id',
    'ip_address',
    'user_agent',
    'details',
    'old_values',
    'new_values'
  ];

  const rows = logs.map((log) => [
    log.id,
    log.created_at,
    log.admin_id,
    log.admin_name,
    log.admin_email,
    log.action,
    log.entity_type,
    log.entity_id,
    log.ip_address,
    log.user_agent,
    log.details,
    log.old_values,
    log.new_values,
  ].map(toCsvSafe).join(','));

  return [headers.join(','), ...rows].join('\n');
}

// All routes require authentication
router.use(auth);

// GET audit logs with optional filtering
router.get('/', async (req, res) => {
  if (!requireSuperadmin(req, res)) {
    return;
  }

  try {
    const {
      adminId,
      adminName,
      search,
      entityType,
      action,
      limit = '100',
      offset = '0',
      startDate,
      endDate
    } = req.query;

    const filters = {
      limit: Math.min(parseInt(limit, 10) || 100, 500), // Cap at 500
      offset: parseInt(offset, 10) || 0,
      ...(adminId && { adminId: parseInt(adminId, 10) }),
      ...(adminName && { adminName }),
      ...(search && { search }),
      ...(entityType && { entityType }),
      ...(action && { action }),
      ...(startDate && { startDate }),
      ...(endDate && { endDate })
    };

    const result = await AuditLogService.getLogs(filters);

    res.json({
      success: true,
      data: result.logs,
      pagination: {
        totalCount: result.totalCount,
        limit: result.limit,
        offset: result.offset,
        hasMore: result.hasMore
      }
    });
  } catch (err) {
    console.error('Error fetching audit logs:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET audit log export report (csv/json)
router.get('/report/export', async (req, res) => {
  if (!requireSuperadmin(req, res)) {
    return;
  }

  try {
    const {
      adminId,
      adminName,
      search,
      entityType,
      action,
      startDate,
      endDate,
      format = 'csv'
    } = req.query;

    const normalizedFormat = String(format).toLowerCase();
    if (!['csv', 'json'].includes(normalizedFormat)) {
      return res.status(400).json({ error: 'Invalid format. Use csv or json.' });
    }

    const filters = {
      ...(adminId && { adminId: parseInt(adminId, 10) }),
      ...(adminName && { adminName }),
      ...(search && { search }),
      ...(entityType && { entityType }),
      ...(action && { action }),
      ...(startDate && { startDate }),
      ...(endDate && { endDate })
    };

    const logs = await AuditLogService.getLogsForReport(filters);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'REPORT_GENERATED',
      entityType: 'audit_logs',
      entityId: stamp,
      newValues: {
        format: normalizedFormat,
        total_records: logs.length,
        filters,
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Audit log report generated (${normalizedFormat.toUpperCase()})`,
    });

    if (normalizedFormat === 'json') {
      const fileName = `audit-report-${stamp}.json`;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.send(JSON.stringify({ generatedAt: new Date().toISOString(), filters, total: logs.length, data: logs }, null, 2));
    }

    const csv = buildAuditCsv(logs);
    const fileName = `audit-report-${stamp}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(csv);
  } catch (err) {
    console.error('Error generating audit report:', err);
    return res.status(500).json({ error: err.message });
  }
});

// GET audit logs for a specific entity
router.get('/entity/:entityType/:entityId', async (req, res) => {
  if (!requireSuperadmin(req, res)) {
    return;
  }

  try {
    const { entityType, entityId } = req.params;

    const logs = await AuditLogService.getEntityLogs(entityType, entityId);

    res.json({
      success: true,
      data: logs
    });
  } catch (err) {
    console.error('Error fetching entity audit logs:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET activity summary
router.get('/summary/activity', async (req, res) => {
  if (!requireSuperadmin(req, res)) {
    return;
  }

  try {
    const { days = '30' } = req.query;
    const summary = await AuditLogService.getActivitySummary(parseInt(days, 10));

    res.json({
      success: true,
      data: summary,
      period_days: parseInt(days, 10)
    });
  } catch (err) {
    console.error('Error fetching activity summary:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET admin activity
router.get('/admin/:adminId', async (req, res) => {
  if (!requireSuperadmin(req, res)) {
    return;
  }

  try {
    const { adminId } = req.params;
    const { limit = '50' } = req.query;

    const logs = await AuditLogService.getAdminActivity(
      parseInt(adminId, 10),
      parseInt(limit, 10)
    );

    res.json({
      success: true,
      data: logs
    });
  } catch (err) {
    console.error('Error fetching admin activity:', err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE old audit logs (SUPERADMIN ONLY)
router.delete('/cleanup/old-logs', async (req, res) => {
  if (!requireSuperadmin(req, res)) {
    return;
  }

  try {
    const { days = '365' } = req.query;
    const deleted = await AuditLogService.deleteOldLogs(parseInt(days, 10));

    res.json({
      success: true,
      message: `Deleted ${deleted} audit log entries older than ${days} days`
    });
  } catch (err) {
    console.error('Error deleting old audit logs:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
