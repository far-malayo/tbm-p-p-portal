# Audit Log System - Quick Setup Guide

## Files Created/Modified

### New Files Created:
1. **`/backend/services/auditLog.js`** - Core audit logging service with all methods
2. **`/backend/middleware/requestMetadata.js`** - Middleware to capture IP and user agent
3. **`/backend/routes/auditLogs.js`** - API endpoints for retrieving audit logs
4. **`AUDIT_LOG_DOCUMENTATION.md`** - Comprehensive documentation

### Modified Files:
1. **`/backend/db/init/001_schema.sql`** - Added audit_logs table and indexes
2. **`/backend/index.js`** - Added requestMetadata middleware and auditLogs route
3. **`/backend/routes/auth.js`** - Added LOGIN and LOGOUT logging
4. **`/backend/routes/admins.js`** - Added audit logging to CREATE, UPDATE, DELETE operations

## Database Setup

The audit_logs table has already been added to `001_schema.sql`. When you start the application:

1. The PostgreSQL extension will be enabled
2. The audit_logs table will be created automatically
3. All indexes will be created for optimal performance

## Testing the Audit System

### 1. Login (triggers LOGIN action)
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "superadmin", "password": "superadmin123"}'
```

### 2. Create an Admin (requires superadmin)
```bash
curl -X POST http://localhost:5000/api/admins \
  -H "Content-Type: application/json" \
  -H "Cookie: token=YOUR_TOKEN_HERE" \
  -d '{
    "name": "Test Admin",
    "email": "test@example.com",
    "username": "testadmin",
    "password": "testpass123",
    "role": "admin"
  }'
```

### 3. View Audit Logs
```bash
curl http://localhost:5000/api/audit-logs \
  -H "Cookie: token=YOUR_TOKEN_HERE"
```

### 4. View Logs for Specific Entity
```bash
curl "http://localhost:5000/api/audit-logs/entity/admin/2" \
  -H "Cookie: token=YOUR_TOKEN_HERE"
```

### 5. Get Activity Summary
```bash
curl "http://localhost:5000/api/audit-logs/summary/activity?days=7" \
  -H "Cookie: token=YOUR_TOKEN_HERE"
```

### 6. Get Specific Admin's Activity
```bash
curl "http://localhost:5000/api/audit-logs/admin/1?limit=20" \
  -H "Cookie: token=YOUR_TOKEN_HERE"
```

## Integration Checklist

✅ Database schema updated
✅ Audit service created
✅ Request metadata middleware added
✅ API routes created
✅ Authentication routes logging
✅ Admin routes logging

**Still to integrate (optional):**
- [ ] Request routes (submit, approve, decline)
- [ ] Manager email management
- [ ] Manual input operations
- [ ] Failed authentication attempts tracking
- [ ] Sensitive field changes tracking

## How to Extend Audit Logging

To add audit logging to additional routes:

### Step 1: Import the Service
```javascript
const AuditLogService = require('../services/auditLog');
```

### Step 2: Log Actions
```javascript
await AuditLogService.logAction({
  adminId: req.user?.id,
  action: 'ACTION_NAME',        // CREATE, UPDATE, DELETE, APPROVE, etc.
  entityType: 'entity_type',    // request, manager_email, etc.
  entityId: entityId,           // String ID of affected entity
  oldValues: oldState,          // Optional: previous values
  newValues: newState,          // Optional: new values
  ipAddress: req.clientIp,      // Automatically available from middleware
  userAgent: req.userAgent,     // Automatically available from middleware
  details: 'Description'        // Optional: human-readable details
});
```

### Example: Request Status Change
```javascript
router.put('/requests/:id/status', auth, async (req, res) => {
  const { status } = req.body;
  
  // Get old values
  const oldResult = await pool.query(
    'SELECT status FROM requests WHERE id = $1', [req.params.id]
  );
  const oldStatus = oldResult.rows[0]?.status;
  
  // Update
  const result = await pool.query(
    'UPDATE requests SET status = $1 WHERE id = $2 RETURNING *',
    [status, req.params.id]
  );
  
  // Log it
  await AuditLogService.logAction({
    adminId: req.user.id,
    action: 'UPDATE',
    entityType: 'request',
    entityId: req.params.id,
    oldValues: { status: oldStatus },
    newValues: { status: result.rows[0].status },
    ipAddress: req.clientIp,
    userAgent: req.userAgent,
    details: `Request status changed from ${oldStatus} to ${status}`
  });
  
  res.json(result.rows[0]);
});
```

## Performance Considerations

1. **Indexes**: The audit_logs table has indexes on frequently queried columns:
   - admin_id
   - entity_type
   - entity_id
   - action
   - created_at (DESC for recent queries)

2. **Query Limits**: API endpoints cap results at 500 for large datasets

3. **Cleanup**: Use the cleanup endpoint to delete old logs:
```bash
curl -X DELETE "http://localhost:5000/api/audit-logs/cleanup/old-logs?days=365" \
  -H "Cookie: token=YOUR_SUPERADMIN_TOKEN"
```

## API Response Examples

### Get Audit Logs - Request
```
GET /api/audit-logs?entityType=admin&limit=10&offset=0
```

### Get Audit Logs - Response
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "admin_id": 1,
      "admin_name": "System Super Admin",
      "admin_email": "tbm-mis@thebellevue.com",
      "action": "CREATE",
      "entity_type": "admin",
      "entity_id": "2",
      "old_values": null,
      "new_values": {
        "name": "Test Admin",
        "email": "test@example.com",
        "username": "testadmin",
        "role": "admin"
      },
      "ip_address": "127.0.0.1",
      "user_agent": "curl/7.64.1",
      "details": "Admin testadmin created",
      "created_at": "2026-04-14T12:30:45.123Z"
    }
  ],
  "pagination": {
    "totalCount": 1,
    "limit": 10,
    "offset": 0,
    "hasMore": false
  }
}
```

## Troubleshooting

**Issue**: Audit logs not being created
- Check that the audit_logs table exists: `SELECT * FROM audit_logs LIMIT 1;`
- Check backend logs for any errors in AuditLogService
- Verify request metadata middleware is loaded before routes

**Issue**: Cannot access audit logs endpoint
- Ensure you're authenticated (have valid JWT token)
- Check that you have admin or superadmin role
- Verify the token is passed correctly in headers or cookies

**Issue**: Permission Denied errors
- Regular admins can only view their own activity logs
- Only superadmins can view all audit logs and delete old logs

## Compliance Notes

The audit log system supports compliance requirements by:
- Tracking who performed what action and when
- Capturing IP addresses and user agents for forensic analysis
- Maintaining immutable audit trails
- Storing before/after values for change tracking
- Providing detailed query and filtering capabilities for investigations
