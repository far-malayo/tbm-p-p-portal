# Audit Log System - UI Guide

## Overview

The Audit Log System now has a complete web UI integrated into the admin dashboard. The audit logs can be accessed at `/audit-logs` after logging in as an admin or superadmin.

## Navigation

The Audit Logs page is accessible from the admin sidebar menu:

1. Click the **burger menu** (☰) in the top-right corner
2. Select **"Audit Logs"** from the navigation menu
3. Or visit: `http://localhost:5173/audit-logs`

## Page Layout

### Header Section
- Title: "Audit Logs" 
- Subtitle: "Track all system actions and changes"

### Filter Section
The filter panel now behaves like the Repository page and allows you to:

- **Search**: Search by action, entity, admin name, IP address, details, or JSON payload content
- **Action**: Select one or more actions from CREATE, UPDATE, DELETE, LOGIN, LOGOUT, APPROVE, DECLINE, COMPLETE, FORWARD, RETURN, VIEW, PRINT, EMAIL_SENT, EMAIL_OPENED, EMAIL_FAILED, EMAIL_SKIPPED, REPORT_GENERATED
- **Entity Type**: Select one or more entity types such as admin, request, manager_email, repository_report, or audit_logs
- **Admin Name**: Select one or more admins, or choose `System` for entries without an admin user
- **Start Date**: Set a start date/time to filter from
- **End Date**: Set an end date/time to filter until
- **Reset Filters**: Clear all filters and start fresh
- **Active Chips**: Click a chip to remove just that filter value

### Results Information
Shows the number of results: "Showing X of Y results (Page Z)"

### Logs Table

The main table displays audit logs with the following columns:

| Column | Description |
|--------|-------------|
| **Timestamp** | When the action occurred (formatted date/time) |
| **Admin** | Who performed the action (name and email) |
| **Action** | What action was performed (color-coded badge) |
| **Entity** | What was affected (type and ID) |
| **Details** | Human-readable description of the action |
| **IP Address** | Where the action came from |
| **Expand** | Click to see detailed change information |

### Action Badges (Color Coded)

| Badge | Color | Meaning |
|-------|-------|---------|
| CREATE | Green | New record was created |
| UPDATE | Blue | Record was modified |
| DELETE | Red | Record was deleted |
| LOGIN | Purple | Admin logged in |
| LOGOUT | Pink | Admin logged out |
| APPROVE | Teal | Request was approved |
| DECLINE | Orange | Request was declined |

### Expanded Details

Click on any row to expand and see:

- **User Agent**: Browser/client information
- **Previous Values**: What the record looked like before the change (JSON format)
- **New Values**: What the record looks like after the change (JSON format)
- **Changes**: Highlighted view showing only what changed (old value → new value)

Example:
```
status: 'pending' → 'approved'
mis_remarks: null → 'All systems configured'
```

### Pagination

At the bottom of the page:
- **Previous Button**: Navigate to the previous page (disabled on first page)
- **Page Info**: Shows current page number
- **Next Button**: Navigate to the next page (disabled if no more results)

The table shows 50 results per page by default.

## Using Filters

### Example 1: Find All Admin Updates
1. Set **Action** to "UPDATE"
2. Set **Entity Type** to "admin"
3. View all admin account changes

### Example 2: Track Specific Admin's Activity
1. Set **Admin Name** to the admin's name
2. Leave other filters empty
3. See all actions performed by that admin

### Example 3: Find Recent Changes
1. Set **Start Date** to 1 week ago
2. Leave **End Date** empty (or set to today)
3. View all recent activity

### Example 4: Investigate Approvals
1. Set **Action** to "APPROVE"
2. Set **Entity Type** to "request"
3. See all request approvals with details

## Features

### Dark Mode Support
The audit logs page respects your theme preference. Toggle the theme using the button in the header.

### Responsive Design
- **Desktop**: Full table view with all columns
- **Tablet**: Optimized layout with condensed spacing
- **Mobile**: Simplified view with essential information

### Real-time Loading
- Loading spinner appears while fetching data
- Error messages display if something goes wrong
- No results message if filters return nothing

### Data Display
- Timestamps are formatted to your local timezone
- JSON data is pretty-printed for readability
- Email addresses and names are displayed for admin tracking
- IP addresses show for forensic analysis

## API Integration

The UI connects to these backend endpoints:

**GET /api/audit-logs**
```
Query Parameters:
- action: "CREATE" | "UPDATE" | "DELETE" | "LOGIN" | "LOGOUT" | "APPROVE" | "DECLINE"
- entityType: "admin" | "request" | "manager_email" | "application_request"
- adminId: number
- startDate: ISO date string
- endDate: ISO date string
- limit: number (1-500, default 100)
- offset: number (default 0)
```

All requests require authentication (admin/superadmin role).

## Common Tasks

### View All Logins
1. Filter **Action** = "LOGIN"
2. Optionally filter by date range
3. See who logged in and when

### Track Request Approvals
1. Filter **Action** = "APPROVE"
2. Filter **Entity Type** = "request"
3. Expand rows to see approval details and remarks

### Find Who Made a Change
1. Filter **Entity Type** = "admin"
2. Filter **Action** = "UPDATE"
3. Look at the **Admin** column to see who made the change

### Review Failed Operations (Future)
When implemented, filter by **Action** = "LOGIN_FAILED" or "ERROR" to investigate issues.

### Audit Trail for a Request
1. Go to the request details page
2. Click "View Audit History" (button would be added to request details)
3. OR manually set filters:
   - **Entity Type** = "request"
   - **Entity ID** = the request ID

## Compliance & Auditing

The audit log system helps with:

✅ **Who did what**: Admin name + action + entity
✅ **When it happened**: Full timestamp with timezone
✅ **Where from**: IP address for forensic analysis
✅ **What changed**: Before/after values in JSON
✅ **Why it happened**: Details field with context
✅ **Complete history**: Can rebuild state of any entity

## Troubleshooting

### "No audit logs found"
- Check your filters - you may have filters set to values with no results
- Click "Reset Filters" to clear and try again
- Ensure there have been actions performed in the selected time period

### "Forbidden" or "Unauthorized"
- You need admin or superadmin role to view audit logs
- Make sure you're logged in
- Try logging out and back in

### Slow loading
- Try narrowing your date range
- Reduce the number of results shown
- Filter by a specific entity type or admin

### Table shows no data
- Page number might be beyond available results
- Click "Previous" to go back
- Reset filters to view all available logs

## Future Enhancements

Planned features for the audit log UI:

- [ ] Export to CSV/JSON option
- [ ] Real-time activity dashboard
- [ ] Charts and statistics views
- [ ] Advanced search with multiple conditions
- [ ] Custom date range presets
- [ ] Audit log retention policy manager
- [ ] Alert/notification setup for suspicious activity
- [ ] Entity-specific audit trails (view from entity page)
- [ ] Bulk operations logging
- [ ] Field-level change tracking
