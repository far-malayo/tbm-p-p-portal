const pool = require('../db');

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
    const {
      adminId,
      entityType,
      action,
      limit = 100,
      offset = 0,
      startDate,
      endDate
    } = filters;

    let query = `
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
      WHERE 1=1
    `;

    const params = [];
    let paramCount = 1;

    if (adminId) {
      query += ` AND al.admin_id = $${paramCount}`;
      params.push(adminId);
      paramCount++;
    }

    if (entityType) {
      query += ` AND al.entity_type = $${paramCount}`;
      params.push(entityType);
      paramCount++;
    }

    if (action) {
      query += ` AND al.action = $${paramCount}`;
      params.push(action);
      paramCount++;
    }

    if (startDate) {
      query += ` AND al.created_at >= $${paramCount}`;
      params.push(new Date(startDate));
      paramCount++;
    }

    if (endDate) {
      query += ` AND al.created_at <= $${paramCount}`;
      params.push(new Date(endDate));
      paramCount++;
    }

    query += ` ORDER BY al.created_at DESC`;
    query += ` LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(limit, offset);

    try {
      const result = await pool.query(query, params);

      // Get total count for pagination
      let countQuery = `SELECT COUNT(*) FROM audit_logs WHERE 1=1`;
      const countParams = [];
      let countParamCount = 1;

      if (adminId) {
        countQuery += ` AND admin_id = $${countParamCount}`;
        countParams.push(adminId);
        countParamCount++;
      }

      if (entityType) {
        countQuery += ` AND entity_type = $${countParamCount}`;
        countParams.push(entityType);
        countParamCount++;
      }

      if (action) {
        countQuery += ` AND action = $${countParamCount}`;
        countParams.push(action);
        countParamCount++;
      }

      if (startDate) {
        countQuery += ` AND created_at >= $${countParamCount}`;
        countParams.push(new Date(startDate));
        countParamCount++;
      }

      if (endDate) {
        countQuery += ` AND created_at <= $${countParamCount}`;
        countParams.push(new Date(endDate));
        countParamCount++;
      }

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
    const {
      adminId,
      entityType,
      action,
      startDate,
      endDate
    } = filters;

    let query = `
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
      WHERE 1=1
    `;

    const params = [];
    let paramCount = 1;

    if (adminId) {
      query += ` AND al.admin_id = $${paramCount}`;
      params.push(adminId);
      paramCount++;
    }

    if (entityType) {
      query += ` AND al.entity_type = $${paramCount}`;
      params.push(entityType);
      paramCount++;
    }

    if (action) {
      query += ` AND al.action = $${paramCount}`;
      params.push(action);
      paramCount++;
    }

    if (startDate) {
      query += ` AND al.created_at >= $${paramCount}`;
      params.push(new Date(startDate));
      paramCount++;
    }

    if (endDate) {
      query += ` AND al.created_at <= $${paramCount}`;
      params.push(new Date(endDate));
      paramCount++;
    }

    query += ` ORDER BY al.created_at DESC`;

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
