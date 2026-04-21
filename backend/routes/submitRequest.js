require('dotenv').config();
const express = require('express');
const router = express.Router();
const pool = require('../db');
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
const AuditLogService = require('../services/auditLog');

const transporter = nodemailer.createTransport({
  host: "mail.thebellevue.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

const FRONTEND_BASE_URL = process.env.FRONTEND_URL || process.env.BASE_URL || 'http://localhost:5173';
const MANAGER_REVIEW_TOKEN_EXPIRES_IN = process.env.MANAGER_REVIEW_TOKEN_EXPIRES_IN || '7d';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createClientError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.expose = true;
  return error;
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

router.post('/', async (req, res) => {
  const {
    associateName,
    department,
    propertyEmployed,
    position,
    dateHired,
    requesterEmail,
    managerName,
    managerEmail,
    applications,
    others
  } = req.body;

  const normalizedRequesterEmail = typeof requesterEmail === 'string' ? requesterEmail.trim() : '';

  const year = new Date().getFullYear();

  const deptCodeMap = {
    "Front Office":    "FO",
    "Housekeeping":    "HK",
    "Security":        "SEC",
    "Human Resources": "HR",
    "Reservations":    "RES",
    "Executive Office":"EO",
    "Room Sales":      "RS",
    "Event Sales":     "ES",
    "Engineering":     "ENG",
    "F&B Service":     "FBS",
    "F&B Kitchen":     "FBK",
    "Qsina":           "QS",
    "Phoenix Court":   "PC",
    "IRD":             "IRD",
    "Poolside":        "PS",
    "JSG":             "JSG",
    "Vuebar":          "VB",
    "Banquet":         "BAN",
    "Bellesoft":       "BEL",
    "Marcomm":         "MAR",
    "Finance":         "FIN",
    "RPJ Audit":       "RPJ",
    "Purchasing":      "PUR",
    "MIS":             "MIS",
  };

  const deptCode = deptCodeMap[department] || "XX";

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const seqResult = await client.query(
      `SELECT COUNT(*) AS count
       FROM requests
       WHERE department = $1
         AND EXTRACT(YEAR FROM created_at) = $2`,
      [department, year]
    );

    const seqNum = String(Number(seqResult.rows[0].count) + 1).padStart(3, '0');
    const requestID = `${year}-${deptCode}-${seqNum}`;

    const insertResult = await client.query(
      `INSERT INTO requests
         (request_id, associate_name, department, property_employed, position, date_hired, manager, requester_email, input_source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, request_public_token`,
      [requestID, associateName, department, propertyEmployed || null, position, dateHired, managerName, normalizedRequesterEmail || null, 'form']
    );

    const parentId = insertResult.rows[0].id;
    const requestPublicToken = insertResult.rows[0].request_public_token;

    const appInserts = (applications || [])
      .filter(a => a.application)
      .map(a =>
        client.query(
          `INSERT INTO application_requests (request_id, application, permission, remarks)
           VALUES ($1, $2, $3, $4)`,
          [parentId, a.application, a.permission, a.remarks]
        )
      );

    const otherInserts = (others || [])
      .filter(o => o.type)
      .map(o =>
        client.query(
          `INSERT INTO other_requests (request_id, type, remarks)
           VALUES ($1, $2, $3)`,
          [parentId, o.type, o.remarks]
        )
      );

    await Promise.all([...appInserts, ...otherInserts]);

    const emailStatuses = [];
    const safeAssociateName = escapeHtml(associateName);
    const safeManagerName = escapeHtml(managerName);
    const safeRequestID = escapeHtml(requestID);

    emailStatuses.push(await sendEmailWithAudit({
      action: 'EMAIL_SENT',
      emailType: 'status_tracker',
      entityType: 'request',
      entityId: requestID,
      recipient: normalizedRequesterEmail,
      skipReason: 'requester email not provided',
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Requester confirmation email for request ${requestID}`,
      mailOptions: normalizedRequesterEmail ? {
        from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
        to: normalizedRequesterEmail,
        subject: `Request Submitted Successfully (Ref: ${requestID})`,
        html: `
          <div style="max-width:600px;margin:auto;border:1px solid #ddd;border-radius:10px;padding:20px;font-family:Arial,sans-serif;background-color:#f9f9f9;">
            <div style="text-align:center;margin-bottom:20px;">
              <img src="cid:logo" alt="Company Logo" style="max-height:80px;">
            </div>
            <h2 style="text-align:center;color:#333;">Request Submitted</h2>
            <p>Hello <b>${safeAssociateName}</b>,</p>
            <p>Your access authorization request has been submitted successfully.</p>
            <div style="margin:18px 0;padding:14px 16px;border-radius:10px;background:#fff4d6;border:1px solid #c99b2d;color:#6d4f00;font-weight:700;text-align:center;letter-spacing:0.6px;text-transform:uppercase;">
              Current Status: Pending Manager Review
            </div>
            <p><strong>Request ID:</strong> ${safeRequestID}</p>
            <p>Thank you,<br/>MIS Department</p>
          </div>
        `,
        attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
      } : null,
    }));

    if (!managerEmail || !process.env.JWT_SECRET) {
      throw createClientError(!managerEmail
        ? 'Manager email is required before submitting the request.'
        : 'JWT_SECRET is not configured. Unable to send manager review email.', 400);
    } else {
      const token = jwt.sign(
        { requestID, type: 'manager_review' },
        process.env.JWT_SECRET,
        { expiresIn: MANAGER_REVIEW_TOKEN_EXPIRES_IN }
      );

      const managerReviewLink = `${FRONTEND_BASE_URL}/managerReview/${token}`;
      const safeManagerReviewLink = escapeHtml(managerReviewLink);
      emailStatuses.push(await sendEmailWithAudit({
        action: 'EMAIL_SENT',
        emailType: 'manager_review',
        entityType: 'request',
        entityId: requestID,
        recipient: managerEmail,
        ipAddress: req.clientIp,
        userAgent: req.userAgent,
        details: `Manager review email for request ${requestID}`,
        mailOptions: {
          from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
          to: managerEmail,
          subject: `New Access Authorization Request (Ref: ${requestID})`,
          html: `
            <div style="max-width: 600px;margin: auto;border: 1px solid #ddd;border-radius: 10px;padding: 20px;font-family: Arial, sans-serif;background-color: #f9f9f9;">
              <div style="text-align: center; margin-bottom: 20px;">
                <img src="cid:logo" alt="Company Logo" style="max-height: 80px;">
              </div>
              <h2 style="text-align: center; color: #333;">Access Authorization Request</h2>
              <p>Hello <b>${safeManagerName}</b>,</p>
              <p>You have a new access request from <b>${safeAssociateName}</b>.</p>
              <p><strong>Request ID:</strong> ${safeRequestID}</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${safeManagerReviewLink}" style="background-color: #B2892E;color: white;padding: 12px 24px;text-decoration: none;border-radius: 5px;font-weight: bold;display: inline-block;">Review Request</a>
              </div>
              <p>Thank you,<br/>MIS Department</p>
            </div>
          `,
          attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
        }
      }));
    }

    const requesterEmailStatus = emailStatuses.find((status) => status.details?.includes('Requester confirmation email'));
    if (normalizedRequesterEmail && requesterEmailStatus && requesterEmailStatus.status !== 'sent') {
      throw createClientError('Requester confirmation email failed. Request was not saved.', 502);
    }

    const managerEmailStatus = emailStatuses.find((status) => status.details?.includes('Manager review email'));
    if (!managerEmailStatus || managerEmailStatus.status !== 'sent') {
      throw createClientError('Manager review email failed. Request was not saved.', 502);
    }

    await client.query('COMMIT');

    await AuditLogService.logAction({
      adminId: null,
      action: 'CREATE',
      entityType: 'request',
      entityId: requestID,
      newValues: {
        associate_name: associateName,
        department,
        property_employed: propertyEmployed || null,
        position,
        date_hired: dateHired || null,
        manager: managerName,
        requester_email: normalizedRequesterEmail || null,
        application_count: (applications || []).filter(a => a.application).length,
        other_count: (others || []).filter(o => o.type).length,
        source: 'form'
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Request ${requestID} created from public form`
    });

    res.json({
      message: 'Request saved successfully',
      requestID,
      emailStatuses,
    });

  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

module.exports = router;