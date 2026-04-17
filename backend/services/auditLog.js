const pool = require('../db');

function parseListValue(value) {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => String(item).split(','))
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function escapeLikeValue(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function buildAuditLogWhere(filters, params) {
  const clauses = ['1=1'];
  const pushParam = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  const adminId = Number.parseInt(filters.adminId, 10);
  if (Number.isInteger(adminId)) {
    clauses.push(`al.admin_id = ${pushParam(adminId)}`);
  }

  const adminNames = parseListValue(filters.adminName || filters.adminNames);
  if (adminNames.length) {
    const includeSystem = adminNames.includes('System');
    const namedAdmins = adminNames.filter((name) => name !== 'System');
    const adminClauses = [];

    if (includeSystem) {
      adminClauses.push('al.admin_id IS NULL');
    }

    if (namedAdmins.length) {
      adminClauses.push(`a.name = ANY(${pushParam(namedAdmins)})`);
    }

    clauses.push(`(${adminClauses.join(' OR ')})`);
  }

  const actions = parseListValue(filters.action || filters.actions);
  if (actions.length) {
    clauses.push(`al.action = ANY(${pushParam(actions)})`);
  }

  const entityTypes = parseListValue(filters.entityType || filters.entityTypes);
  if (entityTypes.length) {
    clauses.push(`al.entity_type = ANY(${pushParam(entityTypes)})`);
  }

  const search = String(filters.search || '').trim();
  if (search) {
    const searchPattern = `%${escapeLikeValue(search)}%`;
    clauses.push(`(
      COALESCE(al.action, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(al.entity_type, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(al.entity_id, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(al.details, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(al.user_agent, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(al.ip_address::text, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(a.name, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(a.email, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(al.old_values::text, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\' OR
      COALESCE(al.new_values::text, '') ILIKE ${pushParam(searchPattern)} ESCAPE '\\'
    )`);
  }

  if (filters.startDate) {
    clauses.push(`al.created_at >= ${pushParam(new Date(filters.startDate))}`);
  }

  if (filters.endDate) {
    clauses.push(`al.created_at <= ${pushParam(new Date(filters.endDate))}`);
  }

  return clauses.join(' AND ');
}

const AuditLogService = {
  /**
   * Log an action to the audit logs table
   * @param {Object} config - Configuration object
   * @param {number} config.adminId - ID of the admin performing the action
   * @param {string} config.action - Action performed (CREATE, UPDATE, DELETE, LOGIN, LOGOUT, etc.)
   * @param {string} config.entityType - Type of entity affected (admin, request, manager_email, etc.)
   * @param {string} config.entityId - ID of the affected entity
   * @param {Object} config.oldValues - Previous values of the entity (optional)
   * @param {Object} config.newValues - New values of the entity (optional)
   * @param {string} config.ipAddress - IP address of the requester
   * @param {string} config.userAgent - User agent of the requester
   * @param {string} config.details - Additional details about the action
   * @returns {Promise<Object>} The audit log record created
   */
  async logAction(config) {
    const {
      adminId,
      action,
      entityType,
      entityId,
      oldValues,
      newValues,
      ipAddress,
      userAgent,
      details
    } = config;

    try {
      const result = await pool.query(
        `INSERT INTO audit_logs (admin_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          adminId || null,
          action,
          entityType,
          entityId ? String(entityId) : null,
          oldValues ? JSON.stringify(oldValues) : null,
          newValues ? JSON.stringify(newValues) : null,
          ipAddress || null,
          userAgent || null,
          details || null
        ]
      );

      return result.rows[0];
    } catch (err) {
      console.error('Error logging audit action:', err);
      // Don't throw - audit logging failures shouldn't break the application
      return null;
    }
  },

  /**
   * Get audit logs with optional filtering
   * @param {Object} filters - Filter options
   * @param {number} filters.adminId - Filter by admin ID
   * @param {string} filters.entityType - Filter by entity type
   * @param {string} filters.action - Filter by action
   * @param {number} filters.limit - Number of records to return (default 100)
   * @param {number} filters.offset - Pagination offset (default 0)
   * @param {string} filters.startDate - Start date for filtering
   * @param {string} filters.endDate - End date for filtering
   * @returns {Promise<Object>} Object containing logs and totalCount
   */
  async getLogs(filters = {}) {
    const limit = Math.min(Number.parseInt(filters.limit, 10) || 100, 500);
    const offset = Number.parseInt(filters.offset, 10) || 0;

    const baseQuery = `
      SELECT 
        al.id,
        al.admin_id,
        a.name AS admin_name,
        a.email AS admin_email,
        al.action,
        al.entity_type,
        al.entity_id,
        al.old_values,
        al.new_values,
        al.ip_address,
        al.user_agent,
        al.details,
        al.created_at
      FROM audit_logs al
      LEFT JOIN admins a ON al.admin_id = a.id
    `;

    const params = [];
    const whereClause = buildAuditLogWhere(filters, params);
    const query = `${baseQuery} WHERE ${whereClause} ORDER BY al.created_at DESC LIMIT $${params.push(limit)} OFFSET $${params.push(offset)}`;

    try {
      const result = await pool.query(query, params);

      // Get total count for pagination
      const countParams = [];
      const countWhereClause = buildAuditLogWhere(filters, countParams);
      const countQuery = `SELECT COUNT(*) FROM audit_logs al LEFT JOIN admins a ON al.admin_id = a.id WHERE ${countWhereClause}`;

      const countResult = await pool.query(countQuery, countParams);
      const totalCount = parseInt(countResult.rows[0].count, 10);

      return {
        logs: result.rows,
        totalCount,
        limit,
        offset,
        hasMore: offset + limit < totalCount
      };
    } catch (err) {
      console.error('Error fetching audit logs:', err);
      throw err;
    }
  },

  /**
   * Get audit logs for report export (no pagination)
   * @param {Object} filters - Filter options
   * @param {number} filters.adminId - Filter by admin ID
   * @param {string} filters.entityType - Filter by entity type
   * @param {string} filters.action - Filter by action
   * @param {string} filters.startDate - Start date for filtering
   * @param {string} filters.endDate - End date for filtering
   * @returns {Promise<Array>} Array of audit log records
   */
  async getLogsForReport(filters = {}) {
    const params = [];
    const whereClause = buildAuditLogWhere(filters, params);

    const query = `
      SELECT
        al.id,
        al.admin_id,
        a.name AS admin_name,
        a.email AS admin_email,
        al.action,
        al.entity_type,
        al.entity_id,
        al.old_values,
        al.new_values,
        al.ip_address,
        al.user_agent,
        al.details,
        al.created_at
      FROM audit_logs al
      LEFT JOIN admins a ON al.admin_id = a.id
      WHERE ${whereClause}
      ORDER BY al.created_at DESC
    `;

    try {
      const result = await pool.query(query, params);
      return result.rows;
    } catch (err) {
      console.error('Error fetching audit report logs:', err);
      throw err;
    }
  },

  /**
   * Get audit logs for a specific entity
   * @param {string} entityType - Type of entity
   * @param {string} entityId - ID of the entity
   * @returns {Promise<Array>} Array of audit log records
   */
  async getEntityLogs(entityType, entityId) {
    try {
      const result = await pool.query(
        `SELECT 
          al.id,
          al.admin_id,
          a.name AS admin_name,
          a.email AS admin_email,
          al.action,
          al.old_values,
          al.new_values,
          al.ip_address,
          al.details,
          al.created_at
        FROM audit_logs al
        LEFT JOIN admins a ON al.admin_id = a.id
        WHERE al.entity_type = $1 AND al.entity_id = $2
        ORDER BY al.created_at DESC`,
        [entityType, String(entityId)]
      );

      return result.rows;
    } catch (err) {
      console.error('Error fetching entity audit logs:', err);
      throw err;
    }
  },

  /**
   * Get a summary of recent activity
   * @param {number} days - Number of days to look back (default 30)
   * @returns {Promise<Object>} Summary statistics
   */
  async getActivitySummary(days = 30) {
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const result = await pool.query(
        `SELECT 
          action,
          entity_type,
          COUNT(*) AS count
        FROM audit_logs
        WHERE created_at >= $1
        GROUP BY action, entity_type
        ORDER BY count DESC`,
        [startDate]
      );

      return result.rows;
    } catch (err) {
      console.error('Error fetching activity summary:', err);
      throw err;
    }
  },

  /**
   * Get admin activity
   * @param {number} adminId - ID of the admin
   * @param {number} limit - Number of records to return
   * @returns {Promise<Array>} Array of audit log records
   */
  async getAdminActivity(adminId, limit = 50) {
    try {
      const result = await pool.query(
        `SELECT 
          id,
          action,
          entity_type,
          entity_id,
          old_values,
          new_values,
          ip_address,
          details,
          created_at
        FROM audit_logs
        WHERE admin_id = $1
        ORDER BY created_at DESC
        LIMIT $2`,
        [adminId, limit]
      );

      return result.rows;
    } catch (err) {
      console.error('Error fetching admin activity:', err);
      throw err;
    }
  },

  /**
   * Delete old audit logs (for archival/cleanup)
   * @param {number} days - Delete logs older than this many days
   * @returns {Promise<number>} Number of rows deleted
   */
  async deleteOldLogs(days = 365) {
    try {
      const date = new Date();
      date.setDate(date.getDate() - days);

      const result = await pool.query(
        `DELETE FROM audit_logs WHERE created_at < $1`,
        [date]
      );

      return result.rowCount;
    } catch (err) {
      console.error('Error deleting old audit logs:', err);
      throw err;
    }
  }
};

module.exports = AuditLogService;
