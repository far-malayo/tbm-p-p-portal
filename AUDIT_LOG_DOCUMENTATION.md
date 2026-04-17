# Audit Log System Documentation

## Overview

The Audit Log System is a comprehensive logging infrastructure that tracks all significant actions performed within the TBM Access Authorization system. It provides accountability, compliance, and forensic capabilities for system administrators.

## Database Schema

### audit_logs Table

```sql
CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT REFERENCES admins(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  old_values JSONB,
  new_values JSONB,
  ip_address INET,
  user_agent TEXT,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### Fields:
- **id**: Unique identifier for the audit log entry
- **admin_id**: ID of the admin who performed the action (NULL for system actions)
- **action**: Type of action performed (e.g., CREATE, UPDATE, DELETE, LOGIN, LOGOUT, APPROVE, DECLINE)
- **entity_type**: Type of entity affected (admin, request, manager_email, etc.)
- **entity_id**: ID of the affected entity
- **old_values**: JSON snapshot of the entity's values before the action
- **new_values**: JSON snapshot of the entity's values after the action
- **ip_address**: IP address of the requester
- **user_agent**: User agent string of the requester
- **details**: Free-form text describing the action
- **created_at**: Timestamp when the action was performed

## API Endpoints

### 1. Get Audit Logs
**Endpoint:** `GET /api/audit-logs`

**Authentication:** Required (Admin/Superadmin only)

**Query Parameters:**
- `adminId` (number, optional): Filter by admin ID
- `adminName` (string, optional): Filter by one or more admin names, or `System`
- `entityType` (string, optional): Filter by one or more entity types
- `action` (string, optional): Filter by one or more actions
- `search` (string, optional): Search across actions, entities, admin names, IPs, details, and JSON payloads
- `startDate` (ISO date string, optional): Filter logs from this date onwards
- `endDate` (ISO date string, optional): Filter logs up to this date
- `limit` (number, default: 100, max: 500): Number of records to return
- `offset` (number, default: 0): Pagination offset

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 123,
      "admin_id": 5,
      "admin_name": "John Doe",
      "admin_email": "john@example.com",
      "action": "UPDATE",
      "entity_type": "request",
      "entity_id": "REQ-2026-001",
      "old_values": { "status": "pending" },
      "new_values": { "status": "approved" },
      "ip_address": "192.168.1.100",
      "user_agent": "Mozilla/5.0...",
      "details": "Request approved by manager",
      "created_at": "2026-04-14T10:30:00Z"
    }
  ],
  "pagination": {
    "totalCount": 1500,
    "limit": 100,
    "offset": 0,
    "hasMore": true
  }
}
```

### 2. Get Entity Audit History
**Endpoint:** `GET /api/audit-logs/entity/:entityType/:entityId`

**Authentication:** Required (Admin/Superadmin only)

**Parameters:**
- `entityType`: Type of entity (e.g., request, admin, manager_email)
- `entityId`: ID of the entity

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 125,
      "admin_id": 5,
      "admin_name": "John Doe",
      "admin_email": "john@example.com",
      "action": "CREATE",
      "old_values": null,
      "new_values": { "status": "pending" },
      "ip_address": "192.168.1.100",
      "details": "Request created",
      "created_at": "2026-04-14T09:00:00Z"
    }
  ]
}
```

### 3. Get Activity Summary
**Endpoint:** `GET /api/audit-logs/summary/activity`

**Authentication:** Required (Admin/Superadmin only)

**Query Parameters:**
- `days` (number, default: 30): Number of days to look back

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "action": "UPDATE",
      "entity_type": "request",
      "count": 245
    },
    {
      "action": "CREATE",
      "entity_type": "request",
      "count": 87
    }
  ],
  "period_days": 30
}
```

### 4. Get Admin Activity
**Endpoint:** `GET /api/audit-logs/admin/:adminId`

**Authentication:** Required (Admin/Superadmin only)

**Parameters:**
- `adminId`: ID of the admin

**Query Parameters:**
- `limit` (number, default: 50): Number of records to return

**Note:** Regular admins can only view their own activity. Superadmins can view any admin's activity.

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 123,
      "action": "APPROVE",
      "entity_type": "request",
      "entity_id": "REQ-2026-001",
      "ip_address": "192.168.1.100",
      "details": "Request approved",
      "created_at": "2026-04-14T10:30:00Z"
    }
  ]
}
```

### 5. Delete Old Audit Logs (Cleanup)
**Endpoint:** `DELETE /api/audit-logs/cleanup/old-logs`

**Authentication:** Required (Superadmin only)

**Query Parameters:**
- `days` (number, default: 365): Delete logs older than this many days

**Response:**
```json
{
  "success": true,
  "message": "Deleted 1234 audit log entries older than 365 days"
}
```

## Service Methods

The audit logging is handled by `AuditLogService` in `/backend/services/auditLog.js`:

### logAction(config)
Logs an action to the audit logs table.

**Example:**
```javascript
const AuditLogService = require('../services/auditLog');

await AuditLogService.logAction({
  adminId: 5,
  action: 'APPROVE',
  entityType: 'request',
  entityId: 'REQ-2026-001',
  oldValues: { status: 'pending' },
  newValues: { status: 'approved' },
  ipAddress: req.clientIp,
  userAgent: req.userAgent,
  details: 'Request approved by manager review'
});
```

### getLogs(filters)
Retrieves audit logs with optional filtering.

### getEntityLogs(entityType, entityId)
Gets the complete audit history for a specific entity.

### getActivitySummary(days)
Returns a summary of activities for the past N days.

### getAdminActivity(adminId, limit)
Gets recent activity for a specific admin.

### deleteOldLogs(days)
Deletes audit logs older than N days (for archival/cleanup).

## Middleware

### requestMetadata
Middleware that captures request metadata (IP address, user agent) for audit logging:

```javascript
// Automatically adds to request object:
req.clientIp     // Client IP address
req.userAgent    // User agent string
```

This middleware is automatically applied to all requests.

## Logged Actions

The system currently logs the following actions:

### Authentication
- **LOGIN**: Admin logs in
- **LOGOUT**: Admin logs out

### Admin Management
- **CREATE**: New admin account created
- **UPDATE**: Admin account updated
- **DELETE**: Admin account deleted

### Additional Actions (ready for integration)
- **APPROVE**: Request approved
- **DECLINE**: Request declined
- **UPDATE**: Request status changed
- **COMPLETE**: Request marked as completed
- **CREATE**: Request created
- **DELETE**: Request deleted

## Integration Examples

### Adding Audit Logging to a Route

```javascript
const AuditLogService = require('../services/auditLog');

router.post('/approve-request/:id', auth, async (req, res) => {
  try {
    // ... your logic here ...

    // Log the action
    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'APPROVE',
      entityType: 'request',
      entityId: requestId,
      oldValues: { status: 'pending' },
      newValues: { status: 'approved' },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Request ${requestId} approved by ${req.user.username}`
    });

    res.json({ success: true, message: 'Request approved' });
  } catch (err) {
    console.error('Error:', err);
    res.status(500).json({ error: err.message });
  }
});
```

## Best Practices

### 1. Always Log Sensitive Operations
- Admin CRUD operations ✓
- Request status changes ✓
- Approval/decline decisions ✓
- Credential management
- Data deletions

### 2. Capture Before and After Values
```javascript
// Get old values before update
const oldRecord = await pool.query('SELECT * FROM requests WHERE id = $1', [id]);

// ... perform update ...

// Get new values
const newRecord = await pool.query('SELECT * FROM requests WHERE id = $1', [id]);

// Log with both
await AuditLogService.logAction({
  oldValues: oldRecord.rows[0],
  newValues: newRecord.rows[0],
  // ... other fields
});
```

### 3. Handle Audit Logging Failures Gracefully
```javascript
try {
  // ... main operation ...
  
  // Audit logging should not fail the operation
  await AuditLogService.logAction({ /* ... */ }).catch(err => {
    console.error('Audit logging failed:', err);
    // Continue - don't throw
  });

  res.json({ success: true });
} catch (err) {
  // Handle main operation error
  res.status(500).json({ error: err.message });
}
```

### 4. Include Relevant Context
```javascript
details: `Request REQ-2026-001 approved by ${req.user.name} (${req.user.email})`
```

## Queries and Reporting

### Get all admins and their activity count in the last 30 days
```sql
SELECT 
  a.id,
  a.name,
  a.email,
  COUNT(al.id) as action_count
FROM admins a
LEFT JOIN audit_logs al ON a.id = al.admin_id 
  AND al.created_at >= NOW() - INTERVAL '30 days'
GROUP BY a.id, a.name, a.email
ORDER BY action_count DESC;
```

### Get change history for a specific request
```sql
SELECT 
  al.created_at,
  a.name as admin_name,
  al.action,
  al.old_values,
  al.new_values,
  al.details
FROM audit_logs al
LEFT JOIN admins a ON al.admin_id = a.id
WHERE al.entity_type = 'request' AND al.entity_id = 'REQ-2026-001'
ORDER BY al.created_at DESC;
```

### Get failed login attempts (actionable if extended)
```sql
SELECT 
  al.created_at,
  al.ip_address,
  COUNT(*) as attempt_count
FROM audit_logs al
WHERE al.action = 'LOGIN_FAILED'
  AND al.created_at >= NOW() - INTERVAL '24 hours'
GROUP BY al.ip_address, DATE(al.created_at)
HAVING COUNT(*) > 5
ORDER BY attempt_count DESC;
```

## Security Considerations

1. **Access Control**: Only admins and superadmins can view audit logs
2. **Superadmin Restrictions**: Only superadmins can delete old logs
3. **Immutability**: Audit logs should never be modified after creation
4. **IP Protection**: Consider hashing/anonymizing IP addresses for privacy
5. **Retention**: Regularly archive and delete old logs based on compliance needs
6. **Performance**: Use indexes on frequently queried fields (admin_id, entity_type, created_at)

## Future Enhancements

1. **Failed Login Tracking**: Add LOGIN_FAILED action for security monitoring
2. **Field-Level Tracking**: Track which specific fields changed in an update
3. **Bulk Operations**: Handle audit logging for bulk operations efficiently
4. **Alerts**: Set up automated alerts for suspicious activity patterns
5. **Export**: Add CSV/JSON export functionality for reports
6. **Retention Policies**: Implement automated retention policies
7. **Data Anonymization**: Implement privacy-compliant anonymization after N days
8. **Real-time Dashboards**: Create admin dashboards for audit visualization
