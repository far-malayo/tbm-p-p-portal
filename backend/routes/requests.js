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

  return {
    request: requestRow,
    applications: appResult.rows,
    others: otherResult.rows,
  };
}

async function sendRequesterCompletionEmail({ request, applications = [], others = [] }, auditMeta = {}) {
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
          <div style="margin:0 auto 18px;padding:14px 18px;border-radius:12px;background:${statusLabel === 'COMPLETED' ? '#e8f4ff' : '#fff4d6'};border:1px solid ${statusLabel === 'COMPLETED' ? '#86bde9' : '#c99b2d'};color:${statusLabel === 'COMPLETED' ? '#0b5c9e' : '#6d4f00'};font-weight:800;text-align:center;letter-spacing:1px;text-transform:uppercase;">
            ${statusLabel}
          </div>
          <h2 style="text-align:center;color:#333;">Request Completed</h2>
          <p>Hello <b>${request.associate_name}</b>,</p>
          <p>Your request <strong>${request.request_id}</strong> has been marked as completed.</p>
          <p style="margin:0 0 12px;color:#444;line-height:1.7;">
            Your credentials are ready for release. Please contact MIS for the next steps.
          </p>
          <div style="margin:18px 0;padding:16px 18px;border-radius:12px;background:#fff;border-left:6px solid #b2892e;box-shadow:0 8px 18px rgba(0,0,0,0.06);">
            <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#8a6a20;font-weight:800;margin-bottom:10px;">MIS Remarks</div>
            <p style="margin:0;color:#444;line-height:1.7;white-space:pre-wrap;">${request.mis_remarks || '-'}</p>
            <p style="margin:0 0 12px;color:#444;line-height:1.7;">
            Your credentials are ready for release. Please contact MIS for the next steps.
          </p>
          </div>
          <h3 style="color:#333;margin:24px 0 10px;">Requested Applications</h3>
          <table style="width:100%;border-collapse:collapse;background:#fff;margin-bottom:18px;">
            <thead>
              <tr style="background:#f2f2f2;">
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Application</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Permission</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${applicationRows}
            </tbody>
          </table>

          <h3 style="color:#333;margin:24px 0 10px;">Other Requested Access</h3>
          <table style="width:100%;border-collapse:collapse;background:#fff;margin-bottom:18px;">
            <thead>
              <tr style="background:#f2f2f2;">
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Type</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${otherRows}
            </tbody>
          </table>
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

async function sendRequesterDecisionEmail({ request, decision }, auditMeta = {}) {
  if (!request.requester_email) {
    await AuditLogService.logAction({
      adminId: auditMeta.adminId || null,
      action: 'EMAIL_SKIPPED',
      entityType: 'request',
      entityId: request.request_id,
      newValues: {
        recipient: null,
        email_type: 'manager_decision',
        skipReason: 'requester email not provided'
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
      details: `Manager decision email skipped for request ${request.request_id}`,
    });

    return { status: 'skipped', recipient: null };
  }

  const isApproved = decision === 'approved';
  const statusText = isApproved ? 'APPROVED' : 'DECLINED';
  const statusBg = isApproved ? '#e8f7ef' : '#fff1f1';
  const statusBorder = isApproved ? '#2e9b57' : '#d94a4a';
  const statusColor = isApproved ? '#1d6d3c' : '#9f2222';

  try {
    await transporter.sendMail({
      from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
      to: request.requester_email,
      subject: `Your Request Was ${statusText} (Ref: ${request.request_id})`,
      html: `
        <div style="max-width:760px;margin:auto;border:1px solid #ddd;border-radius:14px;padding:24px;font-family:Arial,sans-serif;background:#f9f9f9;">
          <div style="text-align:center;margin-bottom:18px;">
            <img src="cid:logo" alt="Company Logo" style="max-height:78px;">
          </div>
          <div style="margin:0 auto 18px;padding:16px 18px;border-radius:14px;background:${statusBg};border:1px solid ${statusBorder};color:${statusColor};font-weight:900;text-align:center;letter-spacing:1.6px;text-transform:uppercase;font-size:16px;">
            ${statusText}
          </div>
          <h2 style="text-align:center;color:#333;margin-top:0;">Manager Decision Received</h2>
          <p>Hello <b>${request.associate_name}</b>,</p>
          <p>Your request <strong>${request.request_id}</strong> has been ${isApproved ? 'approved' : 'declined'} by your manager.</p>
          <div style="margin:18px 0;padding:16px 18px;border-radius:12px;background:#fff;border-left:6px solid ${statusBorder};box-shadow:0 8px 18px rgba(0,0,0,0.06);">
            <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${statusColor};font-weight:800;margin-bottom:10px;">Manager Remarks</div>
            <p style="margin:0;color:#444;line-height:1.7;white-space:pre-wrap;">${request.manager_comment || '-'}</p>
          </div>
          <p style="margin:18px 0 0;"><strong>Manager:</strong> ${request.manager}</p>
          <p style="margin:18px 0 0;">Thank you,<br/>MIS Department</p>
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
        email_type: 'manager_decision'
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
      details: `Requester manager decision email for request ${request.request_id}`,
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
        email_type: 'manager_decision'
      },
      ipAddress: auditMeta.ipAddress,
      userAgent: auditMeta.userAgent,
      details: `Requester manager decision email for request ${request.request_id} failed: ${error.message}`,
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

function normalizeArray(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  return values
    .map((value) => String(value || '').trim())
    .filter(Boolean);
}

function sameProperty(left, right) {
  return String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();
}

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
      `SELECT r.*
       FROM requests r
       WHERE r.request_id = $1`,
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
  const submittedComment = String(comment || '').trim();

  try {
    const rowResult = await pool.query(
      `SELECT id, associate_name, requester_email, manager, property_employed, status, approval_date,
              manager_comment
       FROM requests WHERE request_id = $1`,
      [requestID]
    );
    if (!rowResult.rows.length) return res.status(404).json({ error: 'Request not found' });

    const requestRow = rowResult.rows[0];
    const {
      id: numericId,
      associate_name: associateName,
      requester_email,
      manager,
      property_employed,
      status: currentStatus,
      approval_date: approvalDate,
      manager_comment: storedManagerComment,
    } = requestRow;

    if (currentStatus !== 'pending') {
      return res.status(409).json({ error: 'This request has already been reviewed.' });
    }

    await pool.query(
      `UPDATE requests
       SET status = $1,
           manager_comment = $2,
           approval_date = NOW(), archived = $3
       WHERE id = $4`,
      [status, submittedComment, status === 'declined', numericId]
    );

    const adminEmailStatuses = [];
    if (approved) {
      const adminParams = [];
      let adminSql = `SELECT id, email, name FROM admins`;

      if (property_employed) {
        adminSql += ` WHERE LOWER(TRIM(COALESCE(property_employed, ''))) = LOWER(TRIM($1))`;
        adminParams.push(property_employed);
      }

      adminSql += ` ORDER BY name ASC`;
      const adminResult = await pool.query(adminSql, adminParams);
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

    const requesterDecisionEmail = await sendRequesterDecisionEmail(
      {
        request: {
          request_id: requestID,
          associate_name: associateName,
          requester_email,
          manager,
          property_employed,
          manager_comment: submittedComment,
          approval_date: approvalDate || new Date().toISOString(),
        },
        decision: status,
      },
      {
        adminId: null,
        ipAddress: req.clientIp,
        userAgent: req.userAgent,
      }
    );

    await AuditLogService.logAction({
      adminId: null,
      action: approved ? 'APPROVE' : 'DECLINE',
      entityType: 'request',
      entityId: requestID,
      oldValues: { status: currentStatus },
      newValues: { status, manager_comment: submittedComment },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manager ${approved ? 'approved' : 'declined'} request ${requestID}`
    });

    const updatedResult = await pool.query(
      `SELECT status, manager_comment FROM requests WHERE id = $1`,
      [numericId]
    );

    res.json({ message: `Request has been ${status}`, ...updatedResult.rows[0], emailStatuses: [...adminEmailStatuses, requesterDecisionEmail] });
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
  const tokenAdminId = Number(decoded.adminId);

  if (!tokenAdminId || Number.isNaN(tokenAdminId)) {
    return res.status(401).json({ error: 'This review link is missing admin identity. Please open the request from the repository.' });
  }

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
    const numericId = requestRow.id;

    const adminSelfResult = await pool.query(
      `SELECT id, name, email, role, property_employed FROM admins WHERE id = $1`,
      [tokenAdminId]
    );

    if (!adminSelfResult.rows.length) {
      return res.status(403).json({ error: 'Admin account not found for this review link.' });
    }

    const adminSelf = adminSelfResult.rows[0];

    const activeForwardingResult = await pool.query(
      `SELECT rf.*, fa.name AS from_admin_name, fa.property_employed AS from_property, ta.name AS to_admin_name,
              COALESCE(NULLIF(rf.to_property_employed, ''), ta.property_employed) AS to_property
       FROM request_forwardings rf
       JOIN admins fa ON fa.id = rf.from_admin_id
       JOIN admins ta ON ta.id = rf.to_admin_id
       WHERE rf.request_id = $1 AND rf.status = 'forwarded'
       ORDER BY rf.created_at DESC
       LIMIT 1`,
      [numericId]
    );

    const latestForwardingResult = await pool.query(
      `SELECT rf.*, fa.name AS from_admin_name, fa.property_employed AS from_property, ta.name AS to_admin_name,
              ra.name AS returned_by_admin_name,
              COALESCE(NULLIF(rf.to_property_employed, ''), ta.property_employed) AS to_property
       FROM request_forwardings rf
       JOIN admins fa ON fa.id = rf.from_admin_id
       JOIN admins ta ON ta.id = rf.to_admin_id
       LEFT JOIN admins ra ON ra.id = rf.returned_by_admin_id
       WHERE rf.request_id = $1
       ORDER BY rf.created_at DESC
       LIMIT 1`,
      [numericId]
    );

    const activeForwarding = activeForwardingResult.rows[0] || null;
    const latestForwarding = latestForwardingResult.rows[0] || null;

    const isForwardRecipient = Boolean(activeForwarding && sameProperty(adminSelf.property_employed, activeForwarding.to_property));
    const isForwardOrigin = Boolean(activeForwarding && Number(activeForwarding.from_admin_id) === tokenAdminId);
    const isForwardSourcePropertyPeer = Boolean(activeForwarding && sameProperty(adminSelf.property_employed, activeForwarding.from_property));
    const originalAdminId = Number(requestRow.original_mis_personnel || 0);
    const isOriginalAdmin = originalAdminId > 0 && originalAdminId === tokenAdminId;
    const isReturnedPropertyPeer = Boolean(latestForwarding && latestForwarding.status === 'returned' && sameProperty(adminSelf.property_employed, latestForwarding.to_property));
    const isMatchingProperty = sameProperty(adminSelf.property_employed, requestRow.property_employed);
    const canAccess = adminSelf.role === 'superadmin' || isForwardRecipient || isForwardOrigin || isForwardSourcePropertyPeer || isReturnedPropertyPeer || isOriginalAdmin || (!activeForwarding && isMatchingProperty);

    if (!canAccess) {
      return res.status(403).json({ error: 'You are not allowed to review this request.' });
    }

    await AuditLogService.logAction({
      adminId: tokenAdminId,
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

    const appResult = await pool.query(
      `SELECT id, application, permission, remarks FROM application_requests WHERE request_id = $1 ORDER BY id ASC`,
      [numericId]
    );
    const otherResult = await pool.query(
      `SELECT id, type, remarks FROM other_requests WHERE request_id = $1 ORDER BY id ASC`,
      [numericId]
    );

    const isSourceView = Boolean(activeForwarding && (isForwardOrigin || isOriginalAdmin || isForwardSourcePropertyPeer));
    const forwardingForScope = activeForwarding
      ? (isSourceView ? null : activeForwarding)
      : (isReturnedPropertyPeer && latestForwarding?.status === 'returned' ? latestForwarding : null);
    const selectedAppSet = new Set(normalizeArray(forwardingForScope?.selected_applications));
    const selectedOtherSet = new Set(normalizeArray(forwardingForScope?.selected_others));
    const hasForwardedSelection = selectedAppSet.size > 0 || selectedOtherSet.size > 0;

    const isVisibleApplication = (row) => {
      if (!forwardingForScope) return true;
      if (!hasForwardedSelection) return true;
      const rowId = String(row.id);
      const rowName = String(row.application || '').trim();
      return selectedAppSet.has(rowId) || selectedAppSet.has(rowName);
    };

    const isVisibleOther = (row) => {
      if (!forwardingForScope) return true;
      if (!hasForwardedSelection) return true;
      const rowId = String(row.id);
      const rowType = String(row.type || '').trim();
      return selectedOtherSet.has(rowId) || selectedOtherSet.has(rowType);
    };

    const scopedApplications = appResult.rows.filter(isVisibleApplication);
    const scopedOthers = otherResult.rows.filter(isVisibleOther);

    const adminResult = await pool.query(
      `SELECT id, name, email, property_employed FROM admins ORDER BY name ASC`
    );

    let returnTargetAdminId = null;
    let returnTargetName = '';
    let returnTargetProperty = '';
    if (activeForwarding) {
      returnTargetAdminId = Number(originalAdminId || activeForwarding.from_admin_id);
      if (returnTargetAdminId) {
        const returnTargetResult = await pool.query(
          `SELECT name, property_employed FROM admins WHERE id = $1`,
          [returnTargetAdminId]
        );
        returnTargetName = returnTargetResult.rows[0]?.name || '';
        returnTargetProperty = String(
          returnTargetResult.rows[0]?.property_employed ||
          activeForwarding.from_property ||
          currentPropertyEmployed ||
          ''
        ).trim();
      }
    }

    const canForward = adminSelf.role === 'superadmin'
      || (!activeForwarding && isMatchingProperty);
    const canReturn = adminSelf.role === 'superadmin' || isForwardRecipient;
    const canComplete = adminSelf.role === 'superadmin' || (!activeForwarding && isMatchingProperty);
    const waitingForReturn = Boolean(activeForwarding && !canReturn && (isForwardOrigin || isForwardSourcePropertyPeer || isOriginalAdmin));

    res.json({
      ...requestRow,
      applications: scopedApplications.map((row) => ({
        id: Number(row.id),
        application: row.application,
        permission: row.permission,
        remarks: row.remarks,
      })),
      others: scopedOthers.map((row) => ({
        id: Number(row.id),
        type: row.type,
        remarks: row.remarks,
      })),
      adminList: adminResult.rows,
      currentAdmin: adminSelf,
      activeForwarding: activeForwarding ? {
        id: activeForwarding.id,
        from_admin_id: Number(activeForwarding.from_admin_id),
        from_admin_name: activeForwarding.from_admin_name,
        from_admin_property: activeForwarding.from_property || '',
        to_admin_id: Number(activeForwarding.to_admin_id),
        to_admin_name: `All admins`,
        to_admin_property: activeForwarding.to_property || '',
        forward_scope: activeForwarding.forward_scope,
        selected_applications: normalizeArray(activeForwarding.selected_applications),
        selected_others: normalizeArray(activeForwarding.selected_others),
        forward_message: activeForwarding.forward_message || '',
        created_at: activeForwarding.created_at,
      } : null,
      latestForwarding: latestForwarding ? {
        id: latestForwarding.id,
        status: latestForwarding.status,
        from_admin_id: Number(latestForwarding.from_admin_id),
        from_admin_name: latestForwarding.from_admin_name,
        from_admin_property: latestForwarding.from_property || '',
        to_admin_id: Number(latestForwarding.to_admin_id),
        to_admin_name: `All admins`,
        returned_by_admin_name: latestForwarding.returned_by_admin_name || '',
        returned_by_property: latestForwarding.status === 'returned' ? (latestForwarding.to_property || '') : '',
        forward_scope: latestForwarding.forward_scope,
        selected_applications: normalizeArray(latestForwarding.selected_applications),
        selected_others: normalizeArray(latestForwarding.selected_others),
        to_admin_property: latestForwarding.to_property || '',
        forward_message: latestForwarding.forward_message || '',
        return_message: latestForwarding.return_message || '',
        created_at: latestForwarding.created_at,
        returned_at: latestForwarding.returned_at,
      } : null,
      isForwardedView: isForwardRecipient,
      canReturn,
      canForward,
      canComplete,
      waitingForReturn,
      isForwardSourcePropertyPeer,
      isReturnedPropertyPeer,
      returnTargetAdminId,
      returnTargetName,
      returnTargetProperty,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/requests/mis/:token/complete
router.post("/mis/:token/complete", async (req, res) => {
  const { token } = req.params;
  const { propertyEmployed, remarks, action = 'complete', forwardToProperty, selectedApplications = [], selectedOthers = [], forwardScope = 'whole' } = req.body;

  if (!remarks || !String(remarks).trim()) {
    return res.status(400).json({ error: 'remarks are required' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  const requestID = decoded.requestID;
  const tokenAdminId = Number(decoded.adminId);

  if (!tokenAdminId || Number.isNaN(tokenAdminId)) {
    return res.status(401).json({ error: 'This review link is missing admin identity. Please open the request from the repository.' });
  }

  const normalizedApplications = normalizeArray(selectedApplications);
  const normalizedOthers = normalizeArray(selectedOthers);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const rowResult = await client.query(
      `SELECT id, status, mis_personnel, original_mis_personnel, forwarding_status, property_employed,
              manager_comment
       FROM requests WHERE request_id = $1 FOR UPDATE`,
      [requestID]
    );
    if (!rowResult.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: "Request not found" });
    }

    const {
      id: numericId,
      status: currentStatus,
      original_mis_personnel: originalMisPersonnel,
      property_employed: currentPropertyEmployed,
    } = rowResult.rows[0];

    if (currentStatus === 'completed') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This request has already been completed.' });
    }

    const actorResult = await client.query(
      `SELECT id, name, email, role, property_employed FROM admins WHERE id = $1`,
      [tokenAdminId]
    );

    if (!actorResult.rows.length) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Admin account not found for this review link.' });
    }

    const actor = actorResult.rows[0];
    const actorProperty = String(actor.property_employed || '').trim();

    if ((action === 'complete' || action === 'forward') && !actorProperty) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Current admin property is required to process this request.' });
    }

    const activeForwardingResult = await client.query(
      `SELECT rf.*, fa.name AS from_admin_name, fa.property_employed AS from_property, ta.name AS to_admin_name,
              COALESCE(NULLIF(rf.to_property_employed, ''), ta.property_employed) AS to_property
       FROM request_forwardings rf
       JOIN admins fa ON fa.id = rf.from_admin_id
       JOIN admins ta ON ta.id = rf.to_admin_id
       WHERE rf.request_id = $1 AND rf.status = 'forwarded'
       ORDER BY rf.created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [numericId]
    );

    const activeForwarding = activeForwardingResult.rows[0] || null;

    const normalizedForwardToProperty = String(forwardToProperty || '').trim();

    if (action === 'forward' && !normalizedForwardToProperty) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'forwardToProperty is required when forwarding the request' });
    }

    if (!['complete', 'forward', 'return'].includes(action)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Invalid action' });
    }

    let nextStatus = currentStatus;
    let emailResult = null;
    let responseMessage = '';
    let forwardedApplicationIds = [];
    let forwardedOtherIds = [];

    if (action === 'forward') {
      if (activeForwarding) {
        const actorIsForwardedPropertyAdmin = sameProperty(actor.property_employed, activeForwarding.to_property);
        if (!actorIsForwardedPropertyAdmin && actor.role !== 'superadmin') {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'This request is currently forwarded and waiting for the forwarded property to process it.' });
        }
      }

      if (sameProperty(actor.property_employed, normalizedForwardToProperty)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Forwarding is only allowed to a different property.' });
      }

      if (activeForwarding && sameProperty(normalizedForwardToProperty, activeForwarding.to_property)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'This request is already assigned to that property.' });
      }

      const targetAdminsResult = await client.query(
        `SELECT id, name, email, property_employed
         FROM admins
         WHERE LOWER(TRIM(COALESCE(property_employed, ''))) = LOWER(TRIM($1))
         ORDER BY name ASC`,
        [normalizedForwardToProperty]
      );

      if (!targetAdminsResult.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'No admins found for the selected property.' });
      }

      const targetAdmins = targetAdminsResult.rows;
      const forwardingAnchorAdmin = targetAdmins[0];
      if (forwardScope === 'selected' && !normalizedApplications.length && !normalizedOthers.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Choose at least one item when forwarding selected scope.' });
      }

      const requestApplicationsResult = await client.query(
        `SELECT id, application, permission FROM application_requests WHERE request_id = $1 ORDER BY id ASC`,
        [numericId]
      );
      const requestOthersResult = await client.query(
        `SELECT id, type FROM other_requests WHERE request_id = $1 ORDER BY id ASC`,
        [numericId]
      );

      const activeAppSelection = new Set(normalizeArray(activeForwarding?.selected_applications));
      const activeOtherSelection = new Set(normalizeArray(activeForwarding?.selected_others));
      const activeHasScopedItems = activeAppSelection.size > 0 || activeOtherSelection.size > 0;
      const actorIsForwardedPropertyAdmin = Boolean(activeForwarding && sameProperty(actor.property_employed, activeForwarding.to_property));

      const baseVisibleApplications = (activeForwarding && actorIsForwardedPropertyAdmin && actor.role !== 'superadmin' && activeHasScopedItems)
        ? requestApplicationsResult.rows.filter((row) => {
            const rowId = String(row.id);
            const rowName = String(row.application || '').trim();
            return activeAppSelection.has(rowId) || activeAppSelection.has(rowName);
          })
        : requestApplicationsResult.rows;

      const baseVisibleOthers = (activeForwarding && actorIsForwardedPropertyAdmin && actor.role !== 'superadmin' && activeHasScopedItems)
        ? requestOthersResult.rows.filter((row) => {
            const rowId = String(row.id);
            const rowType = String(row.type || '').trim();
            return activeOtherSelection.has(rowId) || activeOtherSelection.has(rowType);
          })
        : requestOthersResult.rows;

      const baseVisibleAppIds = new Set(baseVisibleApplications.map((row) => String(row.id)));
      const baseVisibleOtherIds = new Set(baseVisibleOthers.map((row) => String(row.id)));

      const baseVisibleAppNamesToIds = new Map();
      for (const row of baseVisibleApplications) {
        const key = String(row.application || '').trim().toLowerCase();
        if (!key) continue;
        if (!baseVisibleAppNamesToIds.has(key)) baseVisibleAppNamesToIds.set(key, []);
        baseVisibleAppNamesToIds.get(key).push(String(row.id));
      }

      const baseVisibleOtherTypesToIds = new Map();
      for (const row of baseVisibleOthers) {
        const key = String(row.type || '').trim().toLowerCase();
        if (!key) continue;
        if (!baseVisibleOtherTypesToIds.has(key)) baseVisibleOtherTypesToIds.set(key, []);
        baseVisibleOtherTypesToIds.get(key).push(String(row.id));
      }

      const resolveSubmittedItems = (submittedItems, visibleIdSet, visibleNameMap) => {
        const resolved = new Set();
        for (const submitted of submittedItems) {
          const value = String(submitted || '').trim();
          if (!value) continue;
          if (visibleIdSet.has(value)) {
            resolved.add(value);
            continue;
          }

          const mappedIds = visibleNameMap.get(value.toLowerCase()) || [];
          mappedIds.forEach((id) => resolved.add(id));
        }
        return Array.from(resolved);
      };

      if (forwardScope === 'whole') {
        forwardedApplicationIds = Array.from(baseVisibleAppIds);
        forwardedOtherIds = Array.from(baseVisibleOtherIds);
      } else {
        forwardedApplicationIds = resolveSubmittedItems(normalizedApplications, baseVisibleAppIds, baseVisibleAppNamesToIds);
        forwardedOtherIds = resolveSubmittedItems(normalizedOthers, baseVisibleOtherIds, baseVisibleOtherTypesToIds);

        if (!forwardedApplicationIds.length && !forwardedOtherIds.length) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'No valid items selected to forward.' });
        }
      }

      if (activeForwarding) {
        await client.query(
          `UPDATE request_forwardings
           SET status = 'returned',
               return_message = COALESCE(return_message, $1),
               returned_by_admin_id = COALESCE(returned_by_admin_id, $2),
               returned_at = COALESCE(returned_at, NOW())
           WHERE id = $3`,
          [`Re-forwarded by ${actor.name}`, actor.id, activeForwarding.id]
        );
      }

      await client.query(
        `INSERT INTO request_forwardings
         (request_id, from_admin_id, to_admin_id, to_property_employed, forward_scope, selected_applications, selected_others, forward_message, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'forwarded')`,
        [numericId, actor.id, forwardingAnchorAdmin.id, normalizedForwardToProperty, forwardScope, forwardedApplicationIds, forwardedOtherIds, String(remarks).trim()]
      );

      await client.query(
        `UPDATE requests
         SET mis_personnel = $1,
             original_mis_personnel = COALESCE(original_mis_personnel, $2),
             property_employed = $3,
             mis_remarks = $4,
             manager_comment = COALESCE(manager_comment, $4),
             forwarding_status = 'forwarded'
         WHERE id = $5`,
        [forwardingAnchorAdmin.id, actor.id, actorProperty, String(remarks).trim(), numericId]
      );

      await client.query('COMMIT');

      if (process.env.JWT_SECRET) {
        const appById = new Map(baseVisibleApplications.map((row) => [String(row.id), row]));
        const otherById = new Map(baseVisibleOthers.map((row) => [String(row.id), row]));
        const forwardedAppLabels = forwardedApplicationIds
          .map((id) => {
            const row = appById.get(String(id));
            if (!row) return null;
            return row.permission ? `${row.application} - ${row.permission}` : row.application;
          })
          .filter(Boolean);
        const forwardedOtherLabels = forwardedOtherIds
          .map((id) => otherById.get(String(id))?.type)
          .filter(Boolean);

        const forwardSummary = forwardScope === 'selected'
          ? [
              forwardedAppLabels.length ? `Applications: ${forwardedAppLabels.join(', ')}` : '',
              forwardedOtherLabels.length ? `Other Requests: ${forwardedOtherLabels.join(', ')}` : '',
            ].filter(Boolean).join('\n')
          : [
              forwardedAppLabels.length ? `Applications: ${forwardedAppLabels.join(', ')}` : 'Applications: none',
              forwardedOtherLabels.length ? `Other Requests: ${forwardedOtherLabels.join(', ')}` : 'Other Requests: none',
            ].join('\n');

        emailResult = [];
        for (const targetAdmin of targetAdmins) {
          const forwardToken = jwt.sign(
            { requestID, adminId: Number(targetAdmin.id) },
            process.env.JWT_SECRET,
            { expiresIn: '100d' }
          );

          const emailStatus = await sendEmailWithAudit({
            action: 'EMAIL_SENT',
            emailType: 'admin_review_forward',
            entityType: 'request',
            entityId: requestID,
            recipient: targetAdmin.email,
            adminId: tokenAdminId,
            ipAddress: req.clientIp,
            userAgent: req.userAgent,
            details: `Forwarded admin review email for request ${requestID}`,
            mailOptions: {
              from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
              to: targetAdmin.email,
              subject: `Forwarded Access Request (Ref: ${requestID})`,
              html: `
              <div style="max-width:640px;margin:auto;border:1px solid #ddd;border-radius:14px;padding:22px;font-family:Arial,sans-serif;background:#f9f9f9;">
                <div style="text-align:center;margin-bottom:18px;">
                  <img src="cid:logo" alt="Company Logo" style="max-height:80px;">
                </div>
                <div style="margin:0 auto 18px;padding:14px 16px;border-radius:12px;background:#fff4d6;border:1px solid #c99b2d;color:#6d4f00;font-weight:800;text-align:center;letter-spacing:1px;text-transform:uppercase;">
                  Forwarded Request
                </div>
                <h2 style="text-align:center;color:#333;">Request Needs Your Review</h2>
                <p>Hello <b>${targetAdmin.name}</b>,</p>
                <p>The request <strong>${requestID}</strong> was forwarded to <strong>${normalizedForwardToProperty}</strong> by <strong>${actorProperty || '-'}</strong>.</p>
                <div style="margin:18px 0;padding:16px 18px;border-radius:12px;background:#fff;border-left:6px solid #b2892e;box-shadow:0 8px 18px rgba(0,0,0,0.06);">
                  <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#8a6a20;font-weight:800;margin-bottom:10px;">Forward Scope</div>
                  <p style="margin:0;color:#444;line-height:1.7;white-space:pre-wrap;">${forwardSummary}</p>
                </div>
                <div style="margin:18px 0;padding:16px 18px;border-radius:12px;background:#fff;border-left:6px solid #b2892e;box-shadow:0 8px 18px rgba(0,0,0,0.06);">
                  <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#8a6a20;font-weight:800;margin-bottom:10px;">Forwarding Message</div>
                  <p style="margin:0;color:#444;line-height:1.7;white-space:pre-wrap;">${String(remarks).trim()}</p>
                </div>
                <div style="text-align:center;margin:28px 0;">
                  <a href="${FRONTEND_BASE_URL}/mis/${forwardToken}" style="background-color:#B2892E;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;display:inline-block;">Open Request</a>
                </div>
                <p>Thank you,<br/>MIS Department</p>
              </div>
            `,
              attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
            }
          });

          emailResult.push(emailStatus);
        }
      }

      responseMessage = 'Request forwarded successfully';
    } else if (action === 'return') {
      if (!activeForwarding) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'This request is not currently forwarded.' });
      }

      const actorIsForwardedPropertyAdmin = sameProperty(actor.property_employed, activeForwarding.to_property);
      if (!actorIsForwardedPropertyAdmin && actor.role !== 'superadmin') {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'Only admins of the forwarded property can return this request.' });
      }

      const returnToAdminId = Number(originalMisPersonnel || activeForwarding.from_admin_id);

      const returnTargetResult = await client.query(
        `SELECT id, name, email, property_employed FROM admins WHERE id = $1`,
        [returnToAdminId]
      );

      if (!returnTargetResult.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Original admin for return could not be found.' });
      }

      const returnTargetAdmin = returnTargetResult.rows[0];
      const returnProperty = String(
        returnTargetAdmin.property_employed ||
        activeForwarding.from_property ||
        currentPropertyEmployed ||
        ''
      ).trim();

      if (!returnProperty) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Unable to determine the return property for this request.' });
      }

      const returnAdminsResult = await client.query(
        `SELECT id, name, email, property_employed
         FROM admins
         WHERE LOWER(TRIM(COALESCE(property_employed, ''))) = LOWER(TRIM($1))
         ORDER BY name ASC`,
        [returnProperty]
      );

      const returnAdmins = returnAdminsResult.rows.length
        ? returnAdminsResult.rows
        : [returnTargetAdmin];
      const returnAnchorAdmin = returnAdmins[0];

      await client.query(
        `UPDATE request_forwardings
         SET status = 'returned',
             return_message = $1,
             returned_by_admin_id = $2,
             returned_at = NOW()
         WHERE id = $3`,
        [String(remarks).trim(), actor.id, activeForwarding.id]
      );

      await client.query(
        `UPDATE requests
         SET mis_personnel = $1,
             forwarding_status = 'returned',
             mis_remarks = $2,
             manager_comment = COALESCE(manager_comment, $2),
             property_employed = COALESCE($3, property_employed)
         WHERE id = $4`,
        [returnAnchorAdmin.id, String(remarks).trim(), returnProperty, numericId]
      );

      await client.query('COMMIT');

      if (process.env.JWT_SECRET) {
        emailResult = [];

        for (const returnAdmin of returnAdmins) {
          const returnToken = jwt.sign(
            { requestID, adminId: Number(returnAdmin.id) },
            process.env.JWT_SECRET,
            { expiresIn: '100d' }
          );

          const emailStatus = await sendEmailWithAudit({
            action: 'EMAIL_SENT',
            emailType: 'admin_review_return',
            entityType: 'request',
            entityId: requestID,
            recipient: returnAdmin.email,
            adminId: tokenAdminId,
            ipAddress: req.clientIp,
            userAgent: req.userAgent,
            details: `Forwarded request returned for request ${requestID}`,
            mailOptions: {
              from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
              to: returnAdmin.email,
              subject: `Forwarded Request Returned (Ref: ${requestID})`,
              html: `
                <div style="max-width:640px;margin:auto;border:1px solid #ddd;border-radius:14px;padding:22px;font-family:Arial,sans-serif;background:#f9f9f9;">
                  <div style="text-align:center;margin-bottom:18px;">
                    <img src="cid:logo" alt="Company Logo" style="max-height:80px;">
                  </div>
                  <div style="margin:0 auto 18px;padding:14px 16px;border-radius:12px;background:#e8f4ff;border:1px solid #86bde9;color:#0b5c9e;font-weight:800;text-align:center;letter-spacing:1px;text-transform:uppercase;">
                    Request Returned
                  </div>
                  <h2 style="text-align:center;color:#333;">Forwarded Request Is Back</h2>
                  <p>Hello <b>${returnAdmin.name}</b>,</p>
                  <p>The forwarded request <strong>${requestID}</strong> was returned by <strong>${actor.name}</strong> to <strong>${returnProperty}</strong>.</p>
                  <div style="margin:18px 0;padding:16px 18px;border-radius:12px;background:#fff;border-left:6px solid #4b9bde;box-shadow:0 8px 18px rgba(0,0,0,0.06);">
                    <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#0b5c9e;font-weight:800;margin-bottom:10px;">Return Message</div>
                    <p style="margin:0;color:#444;line-height:1.7;white-space:pre-wrap;">${String(remarks).trim()}</p>
                  </div>
                  <div style="text-align:center;margin:28px 0;">
                    <a href="${FRONTEND_BASE_URL}/mis/${returnToken}" style="background-color:#B2892E;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;display:inline-block;">Open Request</a>
                  </div>
                  <p>Thank you,<br/>MIS Department</p>
                </div>
              `,
              attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
            }
          });

          emailResult.push(emailStatus);
        }
      }

      responseMessage = 'Request returned to original property successfully';
    } else {
      if (activeForwarding) {
        const actorIsForwardedPropertyAdmin = sameProperty(actor.property_employed, activeForwarding.to_property);
        if (!actorIsForwardedPropertyAdmin && actor.role !== 'superadmin') {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'This request is currently forwarded and waiting for the forwarded property to process it.' });
        }

        await client.query(
          `UPDATE request_forwardings
           SET status = 'returned',
               return_message = COALESCE(return_message, $1),
               returned_at = COALESCE(returned_at, NOW())
           WHERE id = $2`,
          [`Completed by ${actor.name}`, activeForwarding.id]
        );
      }

      const actorIsCurrentPropertyAdmin = sameProperty(actor.property_employed, currentPropertyEmployed);
      if (originalMisPersonnel && Number(originalMisPersonnel) !== Number(actor.id) && actor.role !== 'superadmin' && !actorIsCurrentPropertyAdmin) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'Only admins from the original property can complete this request.' });
      }

      nextStatus = 'completed';

      await client.query(
        `UPDATE requests
         SET mis_personnel = $1,
             original_mis_personnel = COALESCE(original_mis_personnel, $1),
             property_employed = $2,
             mis_remarks = $3,
             completed_at = NOW(),
             forwarding_status = 'none',
             manager_comment = COALESCE(manager_comment, $3),
             status = 'completed'
         WHERE id = $4`,
        [actor.id, actorProperty, String(remarks).trim(), numericId]
      );

      await client.query('COMMIT');

      try {
        const payload = await loadPublicRequestById(numericId);
        if (payload) {
          emailResult = await sendRequesterCompletionEmail(payload, {
            adminId: tokenAdminId,
            ipAddress: req.clientIp,
            userAgent: req.userAgent,
          });
        }
      } catch (emailErr) {
        console.error('Failed to send requester completion email:', emailErr);
      }

      responseMessage = 'Access successfully created';
    }

    await AuditLogService.logAction({
      adminId: tokenAdminId,
      action: action === 'forward' ? 'FORWARD' : action === 'return' ? 'RETURN' : 'COMPLETE',
      entityType: 'request',
      entityId: requestID,
      oldValues: { status: currentStatus },
      newValues: {
        status: nextStatus,
        mis_personnel: Number(tokenAdminId),
        property_employed: action === 'forward'
          ? actorProperty || currentPropertyEmployed
          : actorProperty || currentPropertyEmployed,
        mis_remarks: String(remarks).trim(),
        forward_to_property: normalizedForwardToProperty || null,
        forward_scope: forwardScope,
        selected_applications: action === 'forward' ? forwardedApplicationIds : normalizedApplications,
        selected_others: action === 'forward' ? forwardedOtherIds : normalizedOthers,
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: action === 'forward'
        ? `Request ${requestID} forwarded by admin ${tokenAdminId}`
        : action === 'return'
          ? `Request ${requestID} returned by admin ${tokenAdminId}`
          : `Request ${requestID} completed by admin ${tokenAdminId}`
    });

    res.json({
      message: responseMessage,
      emailResult,
      status: nextStatus,
    });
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
    filterMISPersonnel = "",
    filterSource = "",
    archived = "false",
  } = req.query;

  const normalizedFilterAccess = parseMultiValue(filterAccess);
  const normalizedFilterDepartment = parseMultiValue(filterDepartment);
  const normalizedFilterDate = parseMultiValue(filterDate);
  const normalizedFilterMISPersonnel = parseMultiValue(filterMISPersonnel);
  const normalizedFilterSource = parseMultiValue(filterSource).map((value) => {
    const normalized = String(value).trim().toLowerCase();

    if (normalized === 'manual' || normalized === 'manual input') {
      return 'manual';
    }

    if (normalized === 'system' || normalized === 'public' || normalized === 'public form' || normalized === 'form') {
      return 'form';
    }

    return normalized;
  });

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

  if (normalizedFilterMISPersonnel.length) {
    conditions.push(`(
      EXISTS (SELECT 1 FROM admins a WHERE a.id = r.mis_personnel AND a.name = ANY($${paramIndex})) OR
      EXISTS (SELECT 1 FROM admins a WHERE a.id = r.original_mis_personnel AND a.name = ANY($${paramIndex})) OR
      EXISTS (
        SELECT 1
        FROM request_forwardings rf
        JOIN admins a ON a.id = rf.from_admin_id
        WHERE rf.request_id = r.id AND a.name = ANY($${paramIndex})
      ) OR
      EXISTS (
        SELECT 1
        FROM request_forwardings rf
        JOIN admins a ON a.id = rf.returned_by_admin_id
        WHERE rf.request_id = r.id AND a.name = ANY($${paramIndex})
      )
    )`);
    params.push(normalizedFilterMISPersonnel);
    paramIndex++;
  }

  if (normalizedFilterSource.length) {
    conditions.push(`r.input_source = ANY($${paramIndex})`);
    params.push(normalizedFilterSource);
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
      `SELECT r.id, r.associate_name, r.department, r.position, r.created_at, r.status, r.archived, r.input_source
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

    if (rows.length) {
      const requestIds = rows.map((row) => row.id);
      const personnelResult = await pool.query(
        `SELECT handled.request_id, ARRAY_AGG(DISTINCT handled.name ORDER BY handled.name) AS mis_personnel_names
         FROM (
           SELECT r.id AS request_id, a.name
           FROM requests r
           LEFT JOIN admins a ON a.id = r.mis_personnel
           WHERE r.id = ANY($1)
           UNION ALL
           SELECT r.id AS request_id, a.name
           FROM requests r
           LEFT JOIN admins a ON a.id = r.original_mis_personnel
           WHERE r.id = ANY($1) AND r.original_mis_personnel IS NOT NULL
           UNION ALL
           SELECT rf.request_id, a.name
           FROM request_forwardings rf
           JOIN admins a ON a.id = rf.from_admin_id
           WHERE rf.request_id = ANY($1)
           UNION ALL
           SELECT rf.request_id, a.name
           FROM request_forwardings rf
           JOIN admins a ON a.id = rf.returned_by_admin_id
           WHERE rf.request_id = ANY($1) AND rf.returned_by_admin_id IS NOT NULL
         ) handled
         WHERE handled.name IS NOT NULL AND handled.name <> ''
         GROUP BY handled.request_id`,
        [requestIds]
      );

      const personnelMap = new Map(
        personnelResult.rows.map((row) => [Number(row.request_id), row.mis_personnel_names || []])
      );

      rows.forEach((row) => {
        row.mis_personnel_names = personnelMap.get(Number(row.id)) || [];
      });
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
    const misPersonnelResult = await pool.query(
      `SELECT DISTINCT name
       FROM (
         SELECT a.name FROM requests r LEFT JOIN admins a ON a.id = r.mis_personnel
         UNION ALL
         SELECT a.name FROM requests r LEFT JOIN admins a ON a.id = r.original_mis_personnel
         UNION ALL
         SELECT a.name FROM request_forwardings rf JOIN admins a ON a.id = rf.from_admin_id
         UNION ALL
         SELECT a.name FROM request_forwardings rf JOIN admins a ON a.id = rf.returned_by_admin_id
       ) handled
       WHERE name IS NOT NULL AND name <> ''
       ORDER BY name`
    );

    res.json({
      accessTypes: accessResult.rows.map(r => r.application),
      departments: deptResult.rows.map(r => r.department),
      dates: dateResult.rows.map(r => r.month),
      misPersonnel: misPersonnelResult.rows.map((r) => r.name),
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
    const adminResult = await pool.query(
      `SELECT id, role, property_employed FROM admins WHERE id = $1`,
      [req.user.id]
    );

    if (!adminResult.rows.length) {
      return res.status(403).json({ error: 'Admin account not found' });
    }

    const currentAdmin = adminResult.rows[0];

    const result = await pool.query(
      `SELECT request_id, status, property_employed FROM requests WHERE id = $1`,
      [id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: "Request not found" });
    }

    const { request_id: requestID, status, property_employed: requestProperty } = result.rows[0];

    if (status !== "approved") {
      return res.status(400).json({ error: "Only approved requests can be reviewed" });
    }

    if (currentAdmin.role !== 'superadmin' && !sameProperty(currentAdmin.property_employed, requestProperty)) {
      return res.status(403).json({ error: 'You can only review requests from your property.' });
    }

    const token = jwt.sign(
      { requestID, adminId: req.user.id },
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