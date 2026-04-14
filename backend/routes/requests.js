require('dotenv').config();
const express = require('express');
const router = express.Router();
const pool = require('../db');
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const auth = require('../middleware/auth');
const AuditLogService = require('../services/auditLog');

const transporter = nodemailer.createTransport({
  host: "mail.thebellevue.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const FRONTEND_BASE_URL = process.env.FRONTEND_URL || process.env.BASE_URL || 'http://localhost:5173';
const CREDENTIAL_ENCRYPTION_KEY = process.env.CREDENTIAL_ENCRYPTION_KEY || process.env.JWT_SECRET;
const PUBLIC_COMPLETED_DETAILS_RETENTION_DAYS = (() => {
  const parsed = Number.parseInt(process.env.PUBLIC_COMPLETED_DETAILS_RETENTION_DAYS || '7', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 7;
})();

let credentialEncryptionColumnEnsured = false;

function getPublicDetailsExpiryDate(request) {
  if (!request || request.status !== 'completed' || !request.completed_at) {
    return null;
  }

  const completedAt = new Date(request.completed_at);
  if (Number.isNaN(completedAt.getTime())) {
    return null;
  }

  completedAt.setDate(completedAt.getDate() + PUBLIC_COMPLETED_DETAILS_RETENTION_DAYS);
  return completedAt;
}

function isPublicDetailsExpired(request) {
  const expiry = getPublicDetailsExpiryDate(request);
  if (!expiry) {
    return false;
  }

  return Date.now() > expiry.getTime();
}

async function sendEmailWithAudit({
  action,
  emailType,
  entityType,
  entityId,
  recipient,
  details,
  mailOptions,
  skipReason,
  ipAddress,
  userAgent,
  adminId = null,
}) {
  if (!recipient) {
    await AuditLogService.logAction({
      adminId,
      action: 'EMAIL_SKIPPED',
      entityType,
      entityId,
      newValues: {
        recipient: null,
        email_type: emailType || 'unknown',
        skipReason: skipReason || 'recipient not provided'
      },
      ipAddress,
      userAgent,
      details,
    });

    return { status: 'skipped', recipient: null, details };
  }

  try {
    await transporter.sendMail(mailOptions);

    await AuditLogService.logAction({
      adminId,
      action,
      entityType,
      entityId,
      newValues: {
        recipient,
        email_type: emailType || 'unknown'
      },
      ipAddress,
      userAgent,
      details,
    });

    return { status: 'sent', recipient, details };
  } catch (error) {
    await AuditLogService.logAction({
      adminId,
      action: 'EMAIL_FAILED',
      entityType,
      entityId,
      newValues: {
        recipient,
        email_type: emailType || 'unknown'
      },
      ipAddress,
      userAgent,
      details: `${details} - ${error.message}`,
    });

    return { status: 'failed', recipient, details, error: error.message };
  }
}

function isBcryptHash(value) {
  return typeof value === 'string' && /^\$2[aby]\$\d{2}\$/.test(value);
}

function sanitizeCredentialRow(row) {
  return {
    id: row.id,
    application: row.application,
    username: row.username,
    password: row.password || null,
    has_password: row.has_password !== undefined ? Boolean(row.has_password) : Boolean(row.password),
  };
}

async function ensureCredentialEncryptionColumn() {
  if (credentialEncryptionColumnEnsured) return;

  await pool.query(
    `ALTER TABLE application_credentials
     ADD COLUMN IF NOT EXISTS password_encrypted TEXT`
  );

  credentialEncryptionColumnEnsured = true;
}

async function loadPublicRequest(token) {
  const requestResult = await pool.query(
    `SELECT r.*, a.name AS mis_name
     FROM requests r
     LEFT JOIN admins a ON r.mis_personnel = a.id
     WHERE r.request_public_token = $1`,
    [token]
  );

  if (!requestResult.rows.length) {
    return null;
  }

  const requestRow = requestResult.rows[0];
  const numericId = requestRow.id;
  const appResult = await pool.query(
    `SELECT application, permission, remarks FROM application_requests WHERE request_id = $1`,
    [numericId]
  );
  const otherResult = await pool.query(
    `SELECT type, remarks FROM other_requests WHERE request_id = $1`,
    [numericId]
  );
  const credResult = await pool.query(
    `SELECT id, application, username,
            CASE
              WHEN COALESCE(password_encrypted, '') <> '' THEN pgp_sym_decrypt(password_encrypted::bytea, $2)
              WHEN COALESCE(password, '') <> '' AND NOT (password ~ '^\\$2[aby]\\$\\d{2}\\$') THEN password
              ELSE NULL
            END AS password
     FROM application_credentials WHERE request_id = $1`,
    [numericId, CREDENTIAL_ENCRYPTION_KEY]
  );

  return {
    request: requestRow,
    applications: appResult.rows,
    others: otherResult.rows,
    credentials: credResult.rows.map(sanitizeCredentialRow),
  };
}

async function loadPublicRequestById(id) {
  const requestResult = await pool.query(
    `SELECT r.*, a.name AS mis_name
     FROM requests r
     LEFT JOIN admins a ON r.mis_personnel = a.id
     WHERE r.id = $1`,
    [id]
  );

  if (!requestResult.rows.length) {
    return null;
  }

  const requestRow = requestResult.rows[0];
  const appResult = await pool.query(
    `SELECT application, permission, remarks FROM application_requests WHERE request_id = $1`,
    [id]
  );
  const otherResult = await pool.query(
    `SELECT type, remarks FROM other_requests WHERE request_id = $1`,
    [id]
  );
  const credResult = await pool.query(
    `SELECT id, application, username,
            CASE
              WHEN COALESCE(password_encrypted, '') <> '' THEN pgp_sym_decrypt(password_encrypted::bytea, $2)
              WHEN COALESCE(password, '') <> '' AND NOT (password ~ '^\\$2[aby]\\$\\d{2}\\$') THEN password
              ELSE NULL
            END AS password
     FROM application_credentials WHERE request_id = $1`,
    [id, CREDENTIAL_ENCRYPTION_KEY]
  );

  return {
    request: requestRow,
    applications: appResult.rows,
    others: otherResult.rows,
    credentials: credResult.rows.map(sanitizeCredentialRow),
  };
}

async function sendRequesterCompletionEmail({ request, applications, others, credentials }, auditMeta = {}) {
  if (!request.requester_email) {
    await AuditLogService.logAction({
      adminId: auditMeta.adminId || null,
      action: 'EMAIL_SKIPPED',
      entityType: 'request',
      entityId: request.request_id,
      newValues: {
        recipient: null,
        email_type: 'request_details',
        skipReason: 'requester email not provided'
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
      details: `Requester completion email skipped for request ${request.request_id}`,
    });

    return { status: 'skipped', recipient: null };
  }

  const detailsLink = `${FRONTEND_BASE_URL}/request-details/${request.request_public_token}`;
  const trackerLink = `${FRONTEND_BASE_URL}/request-status/${request.request_public_token}`;
  const statusLabel = String(request.status || '').toUpperCase();
  const applicationRows = applications.length
    ? applications.map((item) => `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;">${item.application}</td>
          <td style="padding:8px;border:1px solid #ddd;">${item.permission || '-'}</td>
          <td style="padding:8px;border:1px solid #ddd;">${item.remarks || '-'}</td>
        </tr>
      `).join('')
    : '<tr><td colspan="3" style="padding:8px;border:1px solid #ddd;">No application requests</td></tr>';

  const otherRows = others.length
    ? others.map((item) => `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;">${item.type}</td>
          <td style="padding:8px;border:1px solid #ddd;">${item.remarks || '-'}</td>
        </tr>
      `).join('')
    : '<tr><td colspan="2" style="padding:8px;border:1px solid #ddd;">No other requests</td></tr>';

  const credentialRows = credentials.length
    ? credentials.map((item) => `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;">${item.application}</td>
          <td style="padding:8px;border:1px solid #ddd;">${item.username || '-'}</td>
          <td style="padding:8px;border:1px solid #ddd;">${item.password || '-'}</td>
        </tr>
      `).join('')
    : '<tr><td colspan="3" style="padding:8px;border:1px solid #ddd;">No credentials recorded</td></tr>';

  try {
    await transporter.sendMail({
      from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
      to: request.requester_email,
      subject: `Your Request Has Been Completed (Ref: ${request.request_id})`,
      html: `
        <div style="max-width:720px;margin:auto;border:1px solid #ddd;border-radius:10px;padding:24px;font-family:Arial,sans-serif;background:#f9f9f9;">
          <div style="text-align:center;margin-bottom:20px;">
            <img src="cid:logo" alt="Company Logo" style="max-height:80px;">
          </div>
          <h2 style="text-align:center;color:#333;">Request Completed</h2>
          <p>Hello <b>${request.associate_name}</b>,</p>
          <p>Your request <strong>${request.request_id}</strong> has been marked as completed.</p>
          <p><strong>Status:</strong> ${statusLabel}</p>
          <div style="text-align:center;margin:24px 0;">
            <a href="${detailsLink}" style="background-color:#B2892E;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;display:inline-block;">View Completed Request</a>
          </div>
          <h3 style="color:#333;">Request Summary</h3>
          <p><strong>Department:</strong> ${request.department}</p>
          <p><strong>Position:</strong> ${request.position}</p>
          <p><strong>Manager:</strong> ${request.manager}</p>
          <p><strong>Requested On:</strong> ${new Date(request.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
          <p><strong>Approved On:</strong> ${request.approval_date ? new Date(request.approval_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '-'}</p>
          <p><strong>Completed On:</strong> ${request.completed_at ? new Date(request.completed_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '-'}</p>
          <p><strong>Manager Remarks:</strong> ${request.manager_comment || '-'}</p>
          <p><strong>MIS Remarks:</strong> ${request.mis_remarks || '-'}</p>
          <p>Thank you,<br/>MIS Department</p>
        </div>
      `,
      attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
    });

    await AuditLogService.logAction({
      adminId: auditMeta.adminId || null,
      action: 'EMAIL_SENT',
      entityType: 'request',
      entityId: request.request_id,
      newValues: {
        recipient: request.requester_email,
        email_type: 'request_details'
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
      details: `Requester completion email for request ${request.request_id}`,
    });

    return { status: 'sent', recipient: request.requester_email };
  } catch (error) {
    await AuditLogService.logAction({
      adminId: auditMeta.adminId || null,
      action: 'EMAIL_FAILED',
      entityType: 'request',
      entityId: request.request_id,
      newValues: {
        recipient: request.requester_email,
        email_type: 'request_details'
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
      details: `Requester completion email for request ${request.request_id} failed: ${error.message}`,
    });

    return { status: 'failed', recipient: request.requester_email, error: error.message };
  }
}

async function logRepositoryAction(req, {
  action,
  entityType = 'request',
  entityId,
  details,
  oldValues,
  newValues,
}) {
  try {
    await AuditLogService.logAction({
      adminId: req.user?.id || null,
      action,
      entityType,
      entityId,
      oldValues,
      newValues,
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details,
    });
  } catch (auditErr) {
    console.error('Failed to write repository audit log:', auditErr);
  }
}

// GET /api/requests/public/:token/status
router.get('/public/:token/status', async (req, res) => {
  const { token } = req.params;

  try {
    const payload = await loadPublicRequest(token);
    if (!payload) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const { request } = payload;
    const expiresAt = getPublicDetailsExpiryDate(request);

    await AuditLogService.logAction({
      adminId: null,
      action: 'EMAIL_OPENED',
      entityType: 'request',
      entityId: request.request_id,
      newValues: {
        email_type: 'status_tracker',
        opened: true
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Status tracker email link opened for request ${request.request_id}`,
    });

    if (isPublicDetailsExpired(request)) {
      return res.status(410).json({
        error: 'Completed request link has expired.',
        requestId: request.request_id,
        status: request.status,
        completedAt: request.completed_at,
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
        detailsAvailable: false,
      });
    }

    res.json({
      requestId: request.request_id,
      status: request.status,
      completedAt: request.completed_at,
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      detailsAvailable: request.status === 'completed',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/requests/public/:token/details
router.get('/public/:token/details', async (req, res) => {
  const { token } = req.params;

  try {
    const payload = await loadPublicRequest(token);
    if (!payload) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const { request, applications, others, credentials } = payload;

    await AuditLogService.logAction({
      adminId: null,
      action: 'EMAIL_OPENED',
      entityType: 'request',
      entityId: request.request_id,
      newValues: {
        email_type: 'request_details',
        opened: true
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Request details email link opened for request ${request.request_id}`,
    });

    if (request.status !== 'completed') {
      return res.status(409).json({ error: 'Request details are only available after MIS completion' });
    }

    const expiresAt = getPublicDetailsExpiryDate(request);
    if (isPublicDetailsExpired(request)) {
      return res.status(410).json({
        error: 'Completed request details link has expired.',
        requestId: request.request_id,
        status: request.status,
        completedAt: request.completed_at,
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
      });
    }

    res.json({
      ...request,
      applications,
      others,
      credentials,
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ─── PUBLIC: Manager review ───────────────────────────────────────────────────

// GET /api/requests/request/:token
router.get('/request/:token', async (req, res) => {
  const { token } = req.params;

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  const requestID = decoded.requestID;

  try {
    const requestResult = await pool.query(
      `SELECT * FROM requests WHERE request_id = $1`,
      [requestID]
    );
    if (!requestResult.rows.length) return res.status(404).json({ error: 'Request not found' });

    const requestRow = requestResult.rows[0];

    await AuditLogService.logAction({
      adminId: null,
      action: 'EMAIL_OPENED',
      entityType: 'request',
      entityId: requestID,
      newValues: {
        email_type: 'manager_review',
        opened: true
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manager review email link opened for request ${requestID}`,
    });

    const numericId = requestRow.id;

    const appResult = await pool.query(
      `SELECT application, permission, remarks FROM application_requests WHERE request_id = $1`,
      [numericId]
    );
    const otherResult = await pool.query(
      `SELECT type, remarks FROM other_requests WHERE request_id = $1`,
      [numericId]
    );

    res.json({
      ...requestRow,
      applications: appResult.rows,
      others: otherResult.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests/request/:token/decision
router.post('/request/:token/decision', async (req, res) => {
  const { token } = req.params;
  const { approved, comment } = req.body;

  if (approved === undefined || !comment) {
    return res.status(400).json({ error: 'Approved status and comment required' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  const requestID = decoded.requestID;
  const status = approved ? 'approved' : 'declined';

  try {
    const rowResult = await pool.query(
      `SELECT id, associate_name, status FROM requests WHERE request_id = $1`,
      [requestID]
    );
    if (!rowResult.rows.length) return res.status(404).json({ error: 'Request not found' });

    const {
      id: numericId,
      associate_name: associateName,
      status: currentStatus,
    } = rowResult.rows[0];

    if (currentStatus !== 'pending') {
      return res.status(409).json({ error: 'This request has already been reviewed.' });
    }

    await pool.query(
      `UPDATE requests
       SET status = $1, manager_comment = $2, approval_date = NOW(), archived = $3
       WHERE id = $4`,
      [status, comment, status === 'declined', numericId]
    );

    const adminEmailStatuses = [];
    if (approved) {
      const adminResult = await pool.query(`SELECT id, email, name FROM admins`);
      for (const admin of adminResult.rows) {
        const adminToken = jwt.sign(
          { requestID, adminId: admin.id },
          process.env.JWT_SECRET,
          { expiresIn: '100d' }
        );

        adminEmailStatuses.push(await sendEmailWithAudit({
          action: 'EMAIL_SENT',
          emailType: 'admin_review',
          entityType: 'request',
          entityId: requestID,
          recipient: admin.email,
          adminId: null,
          ipAddress: req.clientIp,
          userAgent: req.userAgent,
          details: `MIS approval notification email for request ${requestID}`,
          mailOptions: {
            from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
            to: admin.email,
            subject: `Access Request Approved — Action Required (Ref: ${requestID})`,
            html: `
              <div style="max-width:600px;margin:auto;border:1px solid #ddd;border-radius:10px;padding:20px;font-family:Arial,sans-serif;background-color:#f9f9f9;">
                <div style="text-align:center;margin-bottom:20px;">
                  <img src="cid:logo" alt="Company Logo" style="max-height:80px;">
                </div>
                <h2 style="text-align:center;color:#333;">Access Authorization Request Approved</h2>
                <p>Hi <b>${admin.name}</b>,</p>
                <p>${associateName}'s request has <strong>been approved</strong> by the manager. Your action is now required.</p>
                <div style="text-align:center;margin:30px 0;">
                  <a href="${FRONTEND_BASE_URL}/mis/${adminToken}" style="background-color:#B2892E;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;display:inline-block;">Review Request</a>
                </div>
                <hr style="border:none;border-top:1px solid #ccc;margin:20px 0;">
                <small>Request ID: ${requestID}</small>
              </div>
            `,
            attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
          }
        }));
      }
    }

    await AuditLogService.logAction({
      adminId: null,
      action: approved ? 'APPROVE' : 'DECLINE',
      entityType: 'request',
      entityId: requestID,
      oldValues: { status: currentStatus },
      newValues: { status, manager_comment: comment },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manager ${approved ? 'approved' : 'declined'} request ${requestID}`
    });

    const updatedResult = await pool.query(
      `SELECT status, manager_comment FROM requests WHERE id = $1`,
      [numericId]
    );

    res.json({ message: `Request has been ${status}`, ...updatedResult.rows[0], emailStatuses: adminEmailStatuses });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ─── PUBLIC: MIS review (via emailed token) ───────────────────────────────────

// GET /api/requests/mis/:token — fetch request data for MIS review page
router.get('/mis/:token', async (req, res) => {
  const { token } = req.params;

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  const requestID = decoded.requestID;

  try {
    const requestResult = await pool.query(
      `SELECT r.*, a.name AS mis_name
       FROM requests r
       LEFT JOIN admins a ON r.mis_personnel = a.id
       WHERE r.request_id = $1`,
      [requestID]
    );
    if (!requestResult.rows.length) return res.status(404).json({ error: 'Request not found' });

    const requestRow = requestResult.rows[0];

    await AuditLogService.logAction({
      adminId: decoded.adminId || null,
      action: 'EMAIL_OPENED',
      entityType: 'request',
      entityId: requestID,
      newValues: {
        email_type: 'admin_review',
        opened: true
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Admin review email link opened for request ${requestID}`,
    });

    const numericId = requestRow.id;

    const appResult = await pool.query(
      `SELECT application, permission, remarks FROM application_requests WHERE request_id = $1`,
      [numericId]
    );
    const otherResult = await pool.query(
      `SELECT type, remarks FROM other_requests WHERE request_id = $1`,
      [numericId]
    );
    const credResult = await pool.query(
      `SELECT id, application, username,
              CASE
                WHEN COALESCE(password_encrypted, '') <> '' THEN pgp_sym_decrypt(password_encrypted::bytea, $2)
                WHEN COALESCE(password, '') <> '' AND NOT (password ~ '^\\$2[aby]\\$\\d{2}\\$') THEN password
                ELSE NULL
              END AS password
       FROM application_credentials WHERE request_id = $1`,
      [numericId, CREDENTIAL_ENCRYPTION_KEY]
    );
    const adminResult = await pool.query(
      `SELECT id, name, email FROM admins ORDER BY name ASC`
    );

    res.json({
      ...requestRow,
      applications: appResult.rows,
      others: otherResult.rows,
      credentials: credResult.rows.map(sanitizeCredentialRow),
      adminList: adminResult.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests/mis/:token/complete
router.post("/mis/:token/complete", async (req, res) => {
  const { token } = req.params;
  const { misPersonnel, remarks, credentials } = req.body;

  if (!misPersonnel || !remarks || !Array.isArray(credentials)) {
    return res.status(400).json({ error: "misPersonnel, remarks, and credentials are required" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  const requestID = decoded.requestID;
  const client = await pool.connect();

  try {
    if (!CREDENTIAL_ENCRYPTION_KEY) {
      return res.status(500).json({ error: 'Credential encryption key is not configured' });
    }

    await ensureCredentialEncryptionColumn();
    await client.query('BEGIN');

    const rowResult = await client.query(
      `SELECT id, status FROM requests WHERE request_id = $1`,
      [requestID]
    );
    if (!rowResult.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: "Request not found" });
    }

    const { id: numericId, status: currentStatus } = rowResult.rows[0];

    if (currentStatus === 'completed') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This request has already been completed.' });
    }

    for (const cred of credentials) {
      const plainPassword = String(cred.password || '').trim();
      const hashedPassword = plainPassword ? await bcrypt.hash(plainPassword, 10) : null;

      await client.query(
        `INSERT INTO application_credentials (request_id, application, username, password, password_encrypted)
         VALUES (
           $1,
           $2,
           $3,
           $4,
           CASE WHEN $5::text = '' THEN NULL ELSE pgp_sym_encrypt($5, $6)::text END
         )`,
        [
          numericId,
          cred.application,
          cred.username,
          hashedPassword,
          plainPassword,
          CREDENTIAL_ENCRYPTION_KEY,
        ]
      );
    }

    await client.query(
      `UPDATE requests
       SET mis_personnel = $1, mis_remarks = $2, completed_at = NOW(), status = 'completed'
       WHERE id = $3`,
      [Number(misPersonnel), remarks, numericId]
    );

    await client.query('COMMIT');

    try {
      const payload = await loadPublicRequestById(numericId);
      if (payload) {
        await sendRequesterCompletionEmail(payload, {
          adminId: req.user?.id || null,
          ipAddress: req.clientIp,
          userAgent: req.userAgent,
        });
      }
    } catch (emailErr) {
      console.error('Failed to send requester completion email:', emailErr);
    }

    await AuditLogService.logAction({
      adminId: req.user?.id || null,
      action: 'COMPLETE',
      entityType: 'request',
      entityId: requestID,
      oldValues: { status: currentStatus },
      newValues: {
        status: 'completed',
        mis_personnel: Number(misPersonnel),
        mis_remarks: remarks
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Request ${requestID} completed by MIS`
    });

    res.json({ message: "Access successfully created" });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ─── PROTECTED: Admin dashboard ───────────────────────────────────────────────

// GET /api/requests/requests
router.get("/requests", auth, async (req, res) => {
  const parseMultiValue = (rawValue) => {
    const values = Array.isArray(rawValue)
      ? rawValue
      : rawValue
        ? String(rawValue).split(",")
        : [];

    return values.map((value) => String(value).trim()).filter(Boolean);
  };

  const {
    page = 1, limit = 10, search = "",
    sortField = "created_at", sortOrder = "desc",
    filterAccess = "", filterDepartment = "", filterDate = "",
    archived = "false",
  } = req.query;

  const normalizedFilterAccess = parseMultiValue(filterAccess);
  const normalizedFilterDepartment = parseMultiValue(filterDepartment);
  const normalizedFilterDate = parseMultiValue(filterDate);

  const offset = (Number(page) - 1) * Number(limit);
  const isArchived = archived === "true" || archived === "1";

  const conditions = [`r.archived = $1`];
  const params = [isArchived];
  let paramIndex = 2;

  if (search) {
    conditions.push(`(
      r.associate_name ILIKE $${paramIndex} OR
      r.department     ILIKE $${paramIndex + 1} OR
      r.position       ILIKE $${paramIndex + 2} OR
      r.status         ILIKE $${paramIndex + 3} OR
      r.id IN (SELECT request_id FROM application_requests WHERE application ILIKE $${paramIndex + 4}) OR
      r.id IN (SELECT request_id FROM other_requests WHERE type ILIKE $${paramIndex + 5})
    )`);
    const s = `%${search}%`;
    params.push(s, s, s, s, s, s);
    paramIndex += 6;
  }

  if (normalizedFilterAccess.length) {
    const accessConditions = [];
    const selectedAccessTypes = normalizedFilterAccess.filter((value) => value !== "Others");

    if (selectedAccessTypes.length) {
      accessConditions.push(`r.id IN (SELECT request_id FROM application_requests WHERE application = ANY($${paramIndex}))`);
      params.push(selectedAccessTypes);
      paramIndex++;
    }

    if (normalizedFilterAccess.includes("Others")) {
      accessConditions.push(`r.id IN (SELECT request_id FROM other_requests)`);
    }

    conditions.push(`(${accessConditions.join(" OR ")})`);
  }

  if (normalizedFilterDepartment.length) {
    conditions.push(`r.department = ANY($${paramIndex})`);
    params.push(normalizedFilterDepartment);
    paramIndex++;
  }

  if (normalizedFilterDate.length) {
    conditions.push(`TO_CHAR(r.created_at, 'YYYY-MM') = ANY($${paramIndex})`);
    params.push(normalizedFilterDate);
    paramIndex++;
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;
  const allowedSortFields = ["associate_name", "department", "position", "created_at", "status"];
  const safeSortField = allowedSortFields.includes(sortField) ? `r.${sortField}` : "r.created_at";
  const safeSortOrder = sortOrder === "asc" ? "ASC" : "DESC";

  try {
    const countResult = await pool.query(
      `SELECT COUNT(*) AS total FROM requests r ${whereClause}`, params
    );
    const total = parseInt(countResult.rows[0].total);

    const dataResult = await pool.query(
      `SELECT r.id, r.associate_name, r.department, r.position, r.created_at, r.status, r.archived
       FROM requests r ${whereClause}
       ORDER BY ${safeSortField} ${safeSortOrder}
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, Number(limit), offset]
    );

    const rows = dataResult.rows;
    for (const row of rows) {
      const appResult = await pool.query(
        `SELECT application, permission, remarks FROM application_requests WHERE request_id = $1`, [row.id]
      );
      const otherResult = await pool.query(
        `SELECT type, remarks FROM other_requests WHERE request_id = $1`, [row.id]
      );
      row.applications = appResult.rows;
      row.others = otherResult.rows;
    }

    res.json({ data: rows, total });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/requests/requests/filter-options
router.get("/requests/filter-options", auth, async (req, res) => {
  try {
    const accessResult = await pool.query(`SELECT DISTINCT application FROM application_requests ORDER BY application`);
    const deptResult   = await pool.query(`SELECT DISTINCT department FROM requests ORDER BY department`);
    const dateResult   = await pool.query(`SELECT DISTINCT TO_CHAR(created_at, 'YYYY-MM') AS month FROM requests ORDER BY month DESC`);

    res.json({
      accessTypes: accessResult.rows.map(r => r.application),
      departments: deptResult.rows.map(r => r.department),
      dates: dateResult.rows.map(r => r.month),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/requests/requests/report/options
router.get("/requests/report/options", auth, async (req, res) => {
  try {
    const [departmentResult, managerResult, misResult, appResult, propertyResult, otherResult] = await Promise.all([
      pool.query(`SELECT DISTINCT department FROM requests WHERE department IS NOT NULL AND department <> '' ORDER BY department`),
      pool.query(`SELECT DISTINCT manager FROM requests WHERE manager IS NOT NULL AND manager <> '' ORDER BY manager`),
      pool.query(
        `SELECT DISTINCT a.name
         FROM requests r
         JOIN admins a ON a.id = r.mis_personnel
         WHERE a.name IS NOT NULL AND a.name <> ''
         ORDER BY a.name`
      ),
      pool.query(`SELECT DISTINCT application FROM application_requests WHERE application IS NOT NULL AND application <> '' ORDER BY application`),
      pool.query(`SELECT DISTINCT permission FROM application_requests WHERE permission IS NOT NULL AND permission <> '' ORDER BY permission`),
      pool.query(`SELECT DISTINCT type FROM other_requests WHERE type IS NOT NULL AND type <> '' ORDER BY type`),
    ]);

    res.json({
      departments: departmentResult.rows.map((r) => r.department),
      managers: managerResult.rows.map((r) => r.manager),
      misPersonnel: misResult.rows.map((r) => r.name),
      applications: appResult.rows.map((r) => r.application),
      properties: propertyResult.rows.map((r) => r.permission),
      otherTypes: otherResult.rows.map((r) => r.type),
      statuses: ["pending", "approved", "declined", "completed"],
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/requests/requests/report
router.get("/requests/report", auth, async (req, res) => {
  const parseMultiValue = (rawValue) => {
    const values = Array.isArray(rawValue)
      ? rawValue
      : rawValue
      ? String(rawValue).split(",")
      : [];

    return values.map((value) => String(value).trim()).filter(Boolean);
  };

  const normalizedDepartments = parseMultiValue(req.query.department);
  const normalizedManagers = parseMultiValue(req.query.manager);
  const normalizedMISPersonnel = parseMultiValue(req.query.misPersonnel);
  const normalizedApplications = parseMultiValue(req.query.application);
  const normalizedProperties = parseMultiValue(req.query.property);
  const normalizedOtherTypes = parseMultiValue(req.query.otherType);
  const normalizedStatuses = parseMultiValue(req.query.status);

  const {
    dateFrom = "",
    dateTo = "",
    remarks = "",
    archived = "all",
    sortField = "created_at",
    sortOrder = "desc",
  } = req.query;

  const conditions = [];
  const params = [];
  let paramIndex = 1;

  if (archived === "true" || archived === "false") {
    conditions.push(`r.archived = $${paramIndex}`);
    params.push(archived === "true");
    paramIndex++;
  }

  if (normalizedDepartments.length) {
    conditions.push(`r.department = ANY($${paramIndex})`);
    params.push(normalizedDepartments);
    paramIndex++;
  }

  if (normalizedManagers.length) {
    conditions.push(`r.manager = ANY($${paramIndex})`);
    params.push(normalizedManagers);
    paramIndex++;
  }

  if (normalizedMISPersonnel.length) {
    const includeUnassigned = normalizedMISPersonnel.includes("__unassigned__");
    const assignedValues = normalizedMISPersonnel.filter((value) => value !== "__unassigned__");

    if (includeUnassigned && assignedValues.length) {
      conditions.push(`(r.mis_personnel IS NULL OR a.name = ANY($${paramIndex}))`);
      params.push(assignedValues);
      paramIndex++;
    } else if (includeUnassigned) {
      conditions.push(`r.mis_personnel IS NULL`);
    } else {
      conditions.push(`a.name = ANY($${paramIndex})`);
      params.push(assignedValues);
      paramIndex++;
    }
  }

  if (dateFrom) {
    conditions.push(`r.created_at::date >= $${paramIndex}`);
    params.push(dateFrom);
    paramIndex++;
  }

  if (dateTo) {
    conditions.push(`r.created_at::date <= $${paramIndex}`);
    params.push(dateTo);
    paramIndex++;
  }

  if (normalizedApplications.length) {
    conditions.push(
      `EXISTS (
        SELECT 1 FROM application_requests arx
        WHERE arx.request_id = r.id AND arx.application = ANY($${paramIndex})
      )`
    );
    params.push(normalizedApplications);
    paramIndex++;
  }

  if (normalizedProperties.length) {
    conditions.push(
      `EXISTS (
        SELECT 1 FROM application_requests arx
        WHERE arx.request_id = r.id AND arx.permission = ANY($${paramIndex})
      )`
    );
    params.push(normalizedProperties);
    paramIndex++;
  }

  if (normalizedOtherTypes.length) {
    conditions.push(
      `EXISTS (
        SELECT 1 FROM other_requests orx
        WHERE orx.request_id = r.id AND orx.type = ANY($${paramIndex})
      )`
    );
    params.push(normalizedOtherTypes);
    paramIndex++;
  }

  if (remarks) {
    const remarkTokens = String(remarks)
      .split(/[\s,]+/)
      .map((token) => token.trim())
      .filter(Boolean);

    for (const token of remarkTokens) {
      conditions.push(`(
        r.manager_comment ILIKE $${paramIndex}
        OR r.mis_remarks ILIKE $${paramIndex}
        OR EXISTS (
          SELECT 1 FROM application_requests arx
          WHERE arx.request_id = r.id AND arx.remarks ILIKE $${paramIndex}
        )
        OR EXISTS (
          SELECT 1 FROM other_requests orx
          WHERE orx.request_id = r.id AND orx.remarks ILIKE $${paramIndex}
        )
      )`);
      params.push(`%${token}%`);
      paramIndex++;
    }
  }

  if (normalizedStatuses.length) {
    conditions.push(`r.status = ANY($${paramIndex})`);
    params.push(normalizedStatuses);
    paramIndex++;
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const sortFieldMap = {
    request_id: "r.request_id",
    associate_name: "r.associate_name",
    department: "r.department",
    position: "r.position",
    manager: "r.manager",
    mis_name: "a.name",
    status: "r.status",
    archived: "r.archived",
    created_at: "r.created_at",
    approval_date: "r.approval_date",
    completed_at: "r.completed_at",
  };
  const safeSortField = sortFieldMap[sortField] || "r.created_at";
  const safeSortOrder = sortOrder === "asc" ? "ASC" : "DESC";

  try {
    const result = await pool.query(
      `SELECT
        r.id,
        r.request_id,
        r.associate_name,
        r.department,
        r.position,
        r.manager,
        r.manager_comment,
        r.status,
        r.archived,
        r.created_at,
        r.approval_date,
        r.completed_at,
        r.mis_remarks,
        a.name AS mis_name,
        COALESCE(
          array_remove(
            array_agg(
              DISTINCT CASE
                WHEN ar.application IS NULL THEN NULL
                WHEN ar.permission IS NULL OR ar.permission = '' THEN ar.application
                ELSE ar.application || ' (' || ar.permission || ')'
              END
            ),
            NULL
          ),
          '{}'
        ) AS application_properties,
        COALESCE(array_remove(array_agg(DISTINCT ar.application), NULL), '{}') AS applications,
        COALESCE(array_remove(array_agg(DISTINCT ar.permission), NULL), '{}') AS properties,
        COALESCE(array_remove(array_agg(DISTINCT o.type), NULL), '{}') AS others,
        COALESCE(
          array_remove(array_agg(DISTINCT ar.remarks), NULL),
          '{}'
        ) || COALESCE(
          array_remove(array_agg(DISTINCT o.remarks), NULL),
          '{}'
        ) AS associate_remarks
      FROM requests r
      LEFT JOIN admins a ON a.id = r.mis_personnel
      LEFT JOIN application_requests ar ON ar.request_id = r.id
      LEFT JOIN other_requests o ON o.request_id = r.id
      ${whereClause}
      GROUP BY r.id, a.name, r.manager_comment, r.mis_remarks
      ORDER BY ${safeSortField} ${safeSortOrder}, r.id DESC`,
      params
    );

    await logRepositoryAction(req, {
      action: 'REPORT_GENERATED',
      entityType: 'repository_report',
      entityId: 'request-report',
      details: 'Repository request report generated',
      newValues: {
        filters: {
          departments: normalizedDepartments,
          managers: normalizedManagers,
          misPersonnel: normalizedMISPersonnel,
          applications: normalizedApplications,
          properties: normalizedProperties,
          otherTypes: normalizedOtherTypes,
          statuses: normalizedStatuses,
          dateFrom,
          dateTo,
          remarks,
          archived,
          sortField,
          sortOrder,
        },
        totalRecords: result.rows.length,
      },
    });

    res.json({ data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/requests/requests/:id/details
router.get("/requests/:id/details", auth, async (req, res) => {
  const { id } = req.params;

  try {
    const requestResult = await pool.query(
      `SELECT r.*, a.name AS mis_name
       FROM requests r
       LEFT JOIN admins a ON r.mis_personnel = a.id
       WHERE r.id = $1`,
      [id]
    );
    if (!requestResult.rows.length) return res.status(404).json({ error: "Request not found" });

    const request = requestResult.rows[0];
    const appResult   = await pool.query(`SELECT application, permission, remarks FROM application_requests WHERE request_id = $1`, [id]);
    const otherResult = await pool.query(`SELECT type, remarks FROM other_requests WHERE request_id = $1`, [id]);
    const credResult  = await pool.query(
      `SELECT id, application, username,
              CASE
                WHEN COALESCE(password_encrypted, '') <> '' OR COALESCE(password, '') <> '' THEN TRUE
                ELSE FALSE
              END AS has_password
       FROM application_credentials
       WHERE request_id = $1`,
      [id]
    );

    await logRepositoryAction(req, {
      action: 'VIEW',
      entityType: 'request',
      entityId: request.request_id || String(id),
      details: `Viewed request record ${request.request_id || id}`,
      newValues: { request_db_id: Number(id) },
    });

    res.json({
      ...request,
      applications: appResult.rows,
      others: otherResult.rows,
      credentials: credResult.rows.map(sanitizeCredentialRow),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests/requests/:id/credentials/:credentialId/reveal
router.post('/requests/:id/credentials/:credentialId/reveal', auth, async (req, res) => {
  const { id, credentialId } = req.params;
  const { adminPassword } = req.body;

  if (!adminPassword || !String(adminPassword).trim()) {
    return res.status(400).json({ error: 'Admin password is required' });
  }

  if (!CREDENTIAL_ENCRYPTION_KEY) {
    return res.status(500).json({ error: 'Credential encryption key is not configured' });
  }

  try {
    await ensureCredentialEncryptionColumn();

    const adminResult = await pool.query(
      'SELECT password FROM admins WHERE id = $1',
      [req.user.id]
    );

    if (!adminResult.rows.length) {
      return res.status(404).json({ error: 'Admin account not found' });
    }

    const validPassword = await bcrypt.compare(String(adminPassword), adminResult.rows[0].password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid admin password' });
    }

    const credentialResult = await pool.query(
      `SELECT id, request_id, application, username, password, password_encrypted
       FROM application_credentials
       WHERE id = $1 AND request_id = $2`,
      [credentialId, id]
    );

    if (!credentialResult.rows.length) {
      return res.status(404).json({ error: 'Credential not found' });
    }

    const credential = credentialResult.rows[0];
    let revealedPassword = null;

    if (credential.password_encrypted) {
      const decrypted = await pool.query(
        `SELECT pgp_sym_decrypt($1::bytea, $2) AS password`,
        [credential.password_encrypted, CREDENTIAL_ENCRYPTION_KEY]
      );
      revealedPassword = decrypted.rows[0]?.password || null;
    } else if (credential.password && !isBcryptHash(credential.password)) {
      revealedPassword = credential.password;
    }

    if (!revealedPassword) {
      return res.status(404).json({ error: 'Password cannot be revealed for this credential' });
    }

    res.json({
      id: credential.id,
      application: credential.application,
      username: credential.username,
      password: revealedPassword,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/requests/requests/:id/archive
router.put("/requests/:id/archive", auth, async (req, res) => {
  const { id } = req.params;
  const { archived } = req.body;

  if (typeof archived !== 'boolean') {
    return res.status(400).json({ error: 'Archived must be a boolean' });
  }

  try {
    const beforeResult = await pool.query(
      `SELECT request_id, archived FROM requests WHERE id = $1`,
      [id]
    );
    if (!beforeResult.rows.length) return res.status(404).json({ error: 'Request not found' });

    const before = beforeResult.rows[0];

    const result = await pool.query(
      `UPDATE requests SET archived = $1 WHERE id = $2 RETURNING id, request_id, archived`,
      [archived, id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Request not found' });

    await logRepositoryAction(req, {
      action: archived ? 'ARCHIVE' : 'UNARCHIVE',
      entityType: 'request',
      entityId: result.rows[0].request_id || String(id),
      details: `Request ${result.rows[0].request_id || id} ${archived ? 'archived' : 'unarchived'} from repository`,
      oldValues: { archived: before.archived },
      newValues: { archived: result.rows[0].archived },
    });

    res.json({ message: `Request ${archived ? 'archived' : 'unarchived'} successfully` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/requests/requests/:id
router.delete("/requests/:id", auth, async (req, res) => {
  const { id } = req.params;
  const client = await pool.connect();

  try {
    const beforeResult = await client.query(
      `SELECT request_id, status, archived FROM requests WHERE id = $1`,
      [id]
    );
    if (!beforeResult.rows.length) {
      return res.status(404).json({ error: 'Request not found' });
    }
    const before = beforeResult.rows[0];

    await client.query('BEGIN');
    await client.query(`DELETE FROM application_credentials WHERE request_id = $1`, [id]);
    await client.query(`DELETE FROM application_requests WHERE request_id = $1`, [id]);
    await client.query(`DELETE FROM other_requests WHERE request_id = $1`, [id]);
    const result = await client.query(`DELETE FROM requests WHERE id = $1 RETURNING id`, [id]);

    if (!result.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Request not found' });
    }

    await client.query('COMMIT');

    await logRepositoryAction(req, {
      action: 'DELETE',
      entityType: 'request',
      entityId: before.request_id || String(id),
      details: `Deleted request record ${before.request_id || id} from repository`,
      oldValues: {
        status: before.status,
        archived: before.archived,
      },
    });

    res.json({ message: 'Request deleted successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/requests/requests/:id/print
router.post('/requests/:id/print', auth, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      `SELECT request_id FROM requests WHERE id = $1`,
      [id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const requestId = result.rows[0].request_id || String(id);

    await logRepositoryAction(req, {
      action: 'PRINT',
      entityType: 'request',
      entityId: requestId,
      details: `Printed request record ${requestId} from repository`,
    });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests/requests/report/print
router.post('/requests/report/print', auth, async (req, res) => {
  const { totalRecords, selectedColumns, filters } = req.body || {};

  try {
    await logRepositoryAction(req, {
      action: 'PRINT',
      entityType: 'repository_report',
      entityId: 'request-report',
      details: 'Printed repository request report',
      newValues: {
        totalRecords: Number(totalRecords) || 0,
        selectedColumns: Array.isArray(selectedColumns) ? selectedColumns : [],
        filters: filters && typeof filters === 'object' ? filters : {},
      },
    });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/requests/requests/:id/mis-token
// Protected — admin only. Generates a fresh MIS JWT so admins can open the
// MIS review page directly from the repository without waiting for the email link.
router.get("/requests/:id/mis-token", auth, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      `SELECT request_id, status FROM requests WHERE id = $1`,
      [id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Request not found" });
    }

    const { request_id: requestID, status } = result.rows[0];

    if (status !== "approved") {
      return res.status(400).json({ error: "Only approved requests can be reviewed" });
    }

    const token = jwt.sign(
      { requestID },
      process.env.JWT_SECRET,
      { expiresIn: "100d" }
    );

    res.json({ token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;