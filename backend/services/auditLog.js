const pool = require('../db');

class AuditLogService {
  static async logAction(data) {
    try {
      const {
        adminId,
        action,
        entityType,
        entityId,
        newValues,
        oldValues,
        ipAddress,
        userAgent,
        details
      } = data;

      await pool.query(
        `INSERT INTO audit_logs (admin_id, action, entity_type, entity_id, new_values, old_values, ip_address, user_agent, details, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())`,
        [
          adminId,
          action,
          entityType,
          entityId,
          JSON.stringify(newValues || {}),
          JSON.stringify(oldValues || {}),
          ipAddress,
          userAgent,
          details
        ]
      );
    } catch (err) {
      console.error('Error logging audit action:', err);
      // Don't throw - audit logging should not break the main operation
    }
  }

  static async getLogs(filters = {}) {
    try {
      let query = 'SELECT * FROM audit_logs WHERE 1=1';
      const params = [];
      let paramCount = 1;

      if (filters.adminId) {
        query += ` AND admin_id = $${paramCount++}`;
        params.push(filters.adminId);
      }

      if (filters.action) {
        query += ` AND action = $${paramCount++}`;
        params.push(filters.action);
      }

      if (filters.entityType) {
        query += ` AND entity_type = $${paramCount++}`;
        params.push(filters.entityType);
      }

      query += ' ORDER BY created_at DESC LIMIT 1000';

      const result = await pool.query(query, params);
      return result.rows;
    } catch (err) {
      console.error('Error fetching audit logs:', err);
      throw err;
    }
  }
}

module.exports = AuditLogService;
