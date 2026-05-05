# TBM Access Authorization — User Manual

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Role Summary](#2-role-summary)
3. [Associate / Requestor](#3-associate--requestor)
4. [Manager](#4-manager)
5. [MIS Admin](#5-mis-admin)
6. [Super Admin](#6-super-admin)
7. [Common FAQs](#7-common-faqs)

---

## 1. System Overview

The **TBM Access Authorization** system manages the end-to-end process of requesting, approving, and provisioning system access for hotel associates across all properties (Bellevue Manila, Bellevue Bohol, B Hotel Alabang, B Hotel QC).

### How It Works — Process Flow

```
Associate fills form → Manager receives email → Manager approves/declines
        ↓ (if approved)
MIS Admin is notified → MIS Admin provisions access → Request marked Complete
```

### System URLs

| URL | Purpose |
|-----|---------|
| `http://localhost:3000/` | Access request form (public) |
| `http://localhost:3000/misadmin` | Admin login page |
| `http://localhost:3000/repository` | Request management dashboard (admin) |
| `http://localhost:3000/managers` | Manager email management (admin) |
| `http://localhost:3000/accounts` | Admin account management (superadmin) |
| `http://localhost:3000/dropdowns` | Dropdown list management (superadmin) |
| `http://localhost:3000/manual-input` | Manual request entry (admin) |
| `http://localhost:3000/audit-logs` | System audit logs (admin/superadmin) |

---

## 2. Role Summary

| Role | Who They Are | How They Access the System |
|------|-------------|--------------------------|
| **Associate / Requestor** | New hire or existing employee requesting system access | Public web form — no login required |
| **Manager** | Department manager who approves or declines access | Unique email link — no login required |
| **MIS Admin** | MIS team member who provisions system access | Admin login at `/misadmin` |
| **Super Admin** | Senior MIS staff with full system control | Admin login at `/misadmin` |

---

## 3. Associate / Requestor

Associates (employees) use the public form to submit a system access request. No account or login is needed.

### 3.1 Accessing the Form

Open a browser and go to:

```
http://localhost:3000/
```

or

```
http://localhost:3000/form
```

### 3.2 Filling Out the Request Form

The form is divided into two steps.

#### Step 1 — Associate Information

Fill in all required fields:

| Field | Description |
|-------|-------------|
| **Associate Name** | Your full name (minimum 3 characters) |
| **Requester Email** | Your work email address (optional, but recommended to receive status updates) |
| **Department** | Select your department from the dropdown |
| **Property Employed** | Select the property where you are employed |
| **Position** | Your job title or position |
| **Date Hired** | Your start date |
| **Manager** | Select your direct manager from the list (filtered by department) |

> **Tip:** The manager list is filtered by department. Select your department first, then choose your manager.

Click **Next** to proceed to Step 2.

#### Step 2 — Access Requests

Add the specific access you need:

**Application Requests** (for software systems such as OPERA, DELPHI, SUN SYSTEM, etc.):

| Field | Description |
|-------|-------------|
| **Application** | Select the application you need access to |
| **Property** | Select the property for which you need access |
| **Permission & Rights** | Describe the level of access needed (e.g., "Read only", "Full access") |

Click **+ Add Application** to add more applications.

**Other Requests** (for non-software items):

| Field | Description |
|-------|-------------|
| **Type** | Select the type (Email Address, Internet Access, Laptop/Desktop, Others) |
| **Remarks** | Provide additional details |

Click **+ Add Other Request** to add more items.

> **Note:** You must add at least one Application Request **or** one Other Request before submitting.

### 3.3 Submitting the Request

1. Review all entries.
2. Click **Submit Request**.
3. A confirmation dialog will appear — click **Yes, Submit** to confirm.
4. Upon success, you will see your **Request ID** (e.g., `REQ-2026-00123`). Save this for your records.
5. Your manager will receive an email with a link to review your request.

### 3.4 What Happens After Submission

- Your manager receives an email with a unique review link.
- If approved, the MIS team is notified to provision your access.
- If you provided your email, you may receive status notifications.
- You can follow up with MIS using your Request ID if needed.

---

## 4. Manager

Managers review access requests submitted by their associates. No login to the system is required — managers receive a unique link via email for each request.

### 4.1 Receiving the Review Link

When an associate submits a request naming you as their manager, you will receive an email containing a secure review link. The link looks like:

```
http://localhost:3000/managerReview/<unique-token>
```

Click the link to open the review page.

### 4.2 Reviewing the Request

The review page displays:

- **Request ID** and date submitted
- **Associate Profile**: name, department, property, position, date hired
- **Requested Access**: list of applications and/or other access items with permissions and remarks

Review all information carefully before making a decision.

### 4.3 Making a Decision

1. In the **Manager Review** panel on the right, enter your **Remarks** (required).
2. Click one of the following:
   - **APPROVE REQUEST** — to approve the access request. MIS will be notified.
   - **DECLINE REQUEST** — to decline the request.
3. A confirmation dialog will appear. Click **Yes, Continue** to submit your decision, or **Cancel** to go back.

> **Important:** Remarks are mandatory. Provide a clear reason for your decision (e.g., "Approved — associate requires OPERA access for daily operations" or "Declined — position does not require this level of access").

### 4.4 After Making a Decision

- If **Approved**: The page updates to show the approval status and notifies the MIS team to provision the access.
- If **Declined**: The request is closed with your remarks recorded.
- The review link can only be used once — once a decision is made, the form locks.

> **Note:** If the request has already been reviewed, the page will display the current status (Approved, Declined, or Completed) and will not allow further action.

---

## 5. MIS Admin

MIS Admins log into the system to manage and process access requests. This role handles day-to-day operations: processing approved requests, manually entering requests, and forwarding requests to other properties.

### 5.1 Logging In

1. Go to `http://localhost:3000/misadmin`
2. Enter your **Username** and **Password**.
3. Click **Login**.

> If you have forgotten your credentials, contact your Super Admin.

### 5.2 Request Repository

The **Repository** (`/repository`) is the main dashboard for managing all access requests.

#### Viewing Requests

Requests are displayed in a table with the following columns:

| Column | Description |
|--------|-------------|
| Request ID | Unique identifier (e.g., REQ-2026-00123) |
| Associate Name | The employee requesting access |
| Department | Their department |
| Property | Property where they are employed |
| Position | Their job title |
| Date Submitted | When the request was submitted |
| Status | Current status: Pending, Approved, Declined, Completed |

#### Filtering and Searching

Use the search and filter panel to narrow results:

- **Search**: Search by name, request ID, department, or other fields.
- **Status**: Filter by Pending, Approved, Declined, or Completed.
- **Department**, **Property**, **Application**, and other filters are available.
- **Date Range**: Filter by submission date range.
- **Show Archived**: Toggle to include archived requests.

#### Sorting

Click any column header to sort the list. Click again to reverse the sort order.

### 5.3 Viewing a Request

Click on any row in the table to open the detailed request view. The detail panel shows:

- Associate information (name, department, position, date hired, manager)
- Full list of requested applications and other access items
- Manager decision and remarks (if reviewed)
- MIS processing history and remarks

### 5.4 Processing an Approved Request

When a manager approves a request, MIS must provision the access and mark it as complete.

1. Open the approved request from the Repository.
2. Review the associate information and requested applications.
3. Provision the required access in the relevant systems.
4. In the request detail view, enter your **MIS Remarks** to document what was done.
5. Click **Mark as Complete** to close the request.

> The request status will change to **Completed** and the completion date will be recorded.

### 5.5 Forwarding a Request

If a request involves access that is managed by MIS at a different property, you can forward it.

1. Open the approved request.
2. Click **Forward Request**.
3. Select the **target Admin** (MIS admin at the other property).
4. Choose the **forward scope**:
   - **Whole request** — forwards the entire request.
   - **Selected items** — choose specific applications or other items to forward.
5. Optionally add a **message** for the receiving admin.
6. Click **Confirm Forward**.

The receiving admin will see the forwarded request in their Repository. Once they complete their portion, they can return it to you.

#### Returning a Forwarded Request

After completing the forwarded items, the receiving admin clicks **Return Request** and adds a return message. The original admin can then see the return and complete the overall request.

### 5.6 Manually Adding a Request

If an associate cannot submit the form themselves (e.g., no computer access), a MIS Admin can create the request on their behalf.

1. Navigate to **Manual Input** (`/manual-input`) from the sidebar menu.
2. Fill in all the associate's information (same fields as the public form).
3. Add the required application and other access requests.
4. Click **Submit**.

Manual requests are tracked with `input_source: manual` in the system.

### 5.7 Resending Notification Emails

If a manager did not receive the review email, you can resend it from the Repository:

1. Open the request in the Repository.
2. Click the **Resend Email** icon.
3. Select the recipient (manager or other authorized contacts).
4. Confirm to resend.

### 5.8 Printing and Exporting

- **Print**: Click the print icon on any request to open a print-friendly view.
- **Export Report**: From the Repository, configure report columns and filters, then click **Generate Report** to export to Excel (.xlsx).

### 5.9 Archiving Requests

Completed and declined requests can be archived to keep the active list clean. Archived requests are hidden by default but can be revealed using the **Show Archived** filter.

Requests are automatically archived after a configurable number of months (set by `AUTO_ARCHIVE_MONTHS` in the backend configuration, defaulting to 3 months).

### 5.10 Viewing Audit Logs

MIS Admins can view audit logs to track system activity.

1. Click the burger menu (☰) in the top-right corner.
2. Select **Audit Logs**.
3. Use the filters to search by action, entity type, admin name, or date range.
4. Click any row to expand and see before/after values for changes.

> **Note:** Admins can only view their own activity in the admin-specific activity view, but can see all logs in the main Audit Logs page.

---

## 6. Super Admin

Super Admins have all the capabilities of MIS Admins plus full control over system configuration, user management, and audit log maintenance.

### 6.1 Logging In

Same as MIS Admin — go to `http://localhost:3000/misadmin` and log in with your Super Admin credentials.

Default credentials (change immediately after first login):

- **Username:** `superadmin`
- **Password:** `superadmin123`

> **Security:** Change the default password immediately after first use.

### 6.2 Managing Admin Accounts

Navigate to **Accounts** (`/accounts`) from the sidebar.

#### Viewing Admins

The accounts page lists all system admins with their name, email, username, role, property, and creation date.

#### Creating a New Admin

1. Click **Add Admin**.
2. Fill in the required fields:

| Field | Description |
|-------|-------------|
| **Name** | Full name of the admin |
| **Email** | Work email address |
| **Username** | Login username (must be unique) |
| **Property Employed** | The property they manage |
| **Role** | `Admin` or `Super Admin` |
| **Password** | Initial password |
| **Confirm Password** | Re-enter to confirm |

3. Click **Create Account**.

#### Editing an Admin

1. Locate the admin in the list.
2. Click the action menu (⋮) next to their record.
3. Select **Edit**.
4. Update the fields as needed.
5. Click **Save**.

> Password can be changed using the **Change Password** option in the action menu.

#### Deleting an Admin

1. Locate the admin in the list.
2. Click the action menu (⋮).
3. Select **Delete**.
4. Confirm the deletion.

> **Warning:** Deleted admin accounts cannot be recovered. Any requests assigned to a deleted admin will retain the assignment reference but the admin will no longer appear in lists.

### 6.3 Managing Manager Emails

Navigate to **Managers** (`/managers`) from the sidebar. This page maintains two lists:

#### Manager Email List

This list is used to populate the **Manager** dropdown in the access request form. Associates select their manager from this list.

**Adding a Manager:**
1. Click **Add Manager**.
2. Fill in:
   - **Department**: The manager's department.
   - **Manager Name**: Full name.
   - **Email**: Work email address (the review link is sent here).
   - **Property**: Property where the manager works.
3. Click **Save**.

**Editing / Deleting a Manager:**
- Click the action menu (⋮) next to a record to edit or delete.

> **Important:** Removing a manager from this list means they will no longer appear as an option for new requests. Existing requests are unaffected.

#### Authorized Access Emails

This is a secondary list of contacts (e.g., IT leads, department heads) who can also receive email notifications for approved requests.

**Adding an Authorized Contact:**
1. Click **Add Authorized Email**.
2. Fill in the name, department, position, email, and property.
3. Click **Save**.

### 6.4 Managing Dropdown Options

Navigate to **Dropdowns** (`/dropdowns`) from the sidebar. This page controls the values shown in the request form dropdowns.

#### Dropdown Categories

| Category | Used In |
|----------|---------|
| **Applications** | Application dropdown in the request form |
| **Properties** | Property dropdown in the request form and manager list |
| **Departments** | Department dropdown in the request form |
| **Other Requests** | Other request types dropdown in the request form |

#### Adding an Option

1. Click **+ Add** and select the category.
2. Enter the value.
3. Click **Save**.

#### Editing an Option

1. Click the action menu (⋮) next to the option.
2. Select **Edit**.
3. Update the value.
4. Click **Save**.

#### Deleting an Option

1. Click the action menu (⋮) next to the option.
2. Select **Delete** and confirm.

> **Default Property:** One property can be marked as the **default**. This property is pre-selected in the access request form for new submissions. Edit an option and check **Set as Default** to change the default property.

### 6.5 Viewing and Managing Audit Logs

Navigate to **Audit Logs** (`/audit-logs`) from the sidebar.

#### Reading the Logs Table

Each row in the audit log represents one action in the system:

| Column | Description |
|--------|-------------|
| **Timestamp** | When the action occurred |
| **Admin** | Who performed the action (or "System" for automated actions) |
| **Action** | Type of action (color-coded badge) |
| **Entity** | What was affected and its ID |
| **Details** | Description of the action |
| **IP Address** | IP address the action came from |

Click any row to expand and see:
- **User Agent**: Browser or client information
- **Previous Values**: What the data looked like before the change
- **New Values**: What the data looks like after the change
- **Changes**: Side-by-side comparison of what changed

#### Filtering Logs

Use the filter panel to narrow results:

- **Search**: Full-text search across all log fields.
- **Action**: Filter by CREATE, UPDATE, DELETE, LOGIN, LOGOUT, APPROVE, DECLINE, COMPLETE, FORWARD, RETURN, and more.
- **Entity Type**: Filter by admin, request, manager_email, etc.
- **Admin Name**: Filter by a specific admin's activity.
- **Date Range**: Set a start and/or end date.

Click **Reset Filters** to clear all filters.

#### Deleting Old Audit Logs

Super Admins can delete audit logs older than a specified number of days to manage storage:

1. In the Audit Logs page, look for the **Cleanup** option.
2. Specify the number of days (default: 365 — logs older than this will be deleted).
3. Confirm the deletion.

> **Warning:** Deleted audit logs cannot be recovered. Only delete logs after verifying they are no longer needed for compliance or forensic purposes.

#### Common Audit Log Tasks

| Task | Filter Settings |
|------|----------------|
| View all admin logins | Action = LOGIN |
| Track a specific admin's actions | Admin Name = [admin name] |
| Find all request approvals | Action = APPROVE, Entity Type = request |
| See recent changes | Start Date = [one week ago] |
| Investigate a specific request | Entity Type = request, search by request ID |
| Track admin account changes | Entity Type = admin, Action = UPDATE or CREATE or DELETE |

---

## 7. Common FAQs

**Q: I submitted a request but my manager hasn't received the email. What do I do?**  
A: Contact the MIS team and provide your Request ID. An MIS Admin can resend the notification email from the Repository.

**Q: My manager clicked the link but says the page says "Invalid Request." What happened?**  
A: The link may have expired or the request may have already been reviewed. Contact MIS with the Request ID to investigate.

**Q: The form isn't showing my department or manager in the dropdown.**  
A: Dropdown values are managed by the Super Admin. Contact MIS to have your department or manager added to the system.

**Q: I need to update the default property shown on the form.**  
A: A Super Admin can change the default property under **Dropdowns** → **Properties** → edit the desired property and enable **Set as Default**.

**Q: Can a manager delegate the review to someone else?**  
A: The review link is tied to a specific request. The manager can share the link with an authorized delegate, but the system will record the decision under the original manager's name. The "Approved By" field may be updated with the actual approver if different.

**Q: How long are requests kept in the system?**  
A: Requests are automatically archived after a set period (default: 3 months). Archived requests can still be viewed by enabling the **Show Archived** filter in the Repository. Audit logs are retained for up to 1 year by default and can be managed by Super Admins.

**Q: I need to access the system from a different property. Who do I contact?**  
A: Contact your Super Admin. They can create an admin account with the appropriate property assignment.

**Q: Can a request be re-opened after it is marked Declined or Completed?**  
A: No. Declined and completed requests cannot be re-opened. A new request must be submitted if access is still needed.
