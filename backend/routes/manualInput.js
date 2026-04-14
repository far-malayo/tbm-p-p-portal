require('dotenv').config();
const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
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

function buildStatusLink(requestPublicToken) {
  return `${FRONTEND_BASE_URL}/request-status/${requestPublicToken}`;
}

async function sendEmailWithAudit({
  action,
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
      newValues: { recipient: null, skipReason: skipReason || 'recipient not provided' },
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
      newValues: { recipient },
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
      newValues: { recipient },
      ipAddress,
      userAgent,
      details: `${details} - ${error.message}`,
    });

    return { status: 'failed', recipient, details, error: error.message };
  }
}

// POST - Create a manual input record
router.post('/', auth, async (req, res) => {
  const {
    associateName,
    associateEmail,
    department,
    position,
    dateHired,
    managerName,
    managerEmail,
    applications,
    others,
    credentials,
    credentialsDone,
    approvalStatus,
    dateSubmitted,
    dateApprovedByManager,
    dateAccessCreated,
    managerComment,
    misRemarks,
    misPerson,
  } = req.body;

  const normalizedAssociateEmail = typeof associateEmail === 'string' ? associateEmail.trim() : '';
  const normalizedManagerEmail = typeof managerEmail === 'string' ? managerEmail.trim() : '';
  const isCompletedByAdmin = Boolean(credentialsDone);
  const computedStatus = isCompletedByAdmin
    ? 'completed'
    : (approvalStatus === 'approved' ? 'approved' : 'pending');

  // Validate required fields
  if (!associateName || !department || !position || !dateHired || !managerName) {
    return res.status(400).json({
      message: 'Missing required fields: associateName, department, position, dateHired, managerName',
    });
  }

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

    // Generate request ID based on year and department
    const seqResult = await client.query(
      `SELECT COUNT(*) AS count
       FROM requests
       WHERE department = $1
         AND EXTRACT(YEAR FROM created_at) = $2`,
      [department, year]
    );

    const seqNum = String(Number(seqResult.rows[0].count) + 1).padStart(3, '0');
    const requestID = `${year}-${deptCode}-${seqNum}`;

    // Insert the main request record
    const insertResult = await client.query(
      `INSERT INTO requests
         (request_id, associate_name, department, position, date_hired, manager,
         requester_email, status, input_source, credentials_done, mis_personnel, created_at,
         approval_date, manager_comment, mis_remarks, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING id, request_public_token`,
      [
        requestID,
        associateName,
        department,
        position,
        dateHired,
        managerName,
        normalizedAssociateEmail || null,
        computedStatus,
        'manual',
        isCompletedByAdmin,
        misPerson ? parseInt(misPerson) : req.user.id,
        dateSubmitted || new Date().toISOString(),
        (computedStatus === 'approved' || computedStatus === 'completed')
          ? (dateApprovedByManager || new Date().toISOString())
          : null,
        managerComment || null,
        misRemarks || null,
        isCompletedByAdmin ? (dateAccessCreated || new Date().toISOString()) : null,
      ]
    );

    const parentId = insertResult.rows[0].id;
    const requestPublicToken = insertResult.rows[0].request_public_token;

    // Insert applications if any
    const appInserts = (applications || [])
      .filter(a => a.application)
      .map(a =>
        client.query(
          `INSERT INTO application_requests (request_id, application, permission, remarks)
           VALUES ($1, $2, $3, $4)`,
          [parentId, a.application, a.property || a.permission || null, a.remarks]
        )
      );

    // Insert other requests if any
    const otherInserts = (others || [])
      .filter(o => o.type)
      .map(o =>
        client.query(
          `INSERT INTO other_requests (request_id, type, remarks)
           VALUES ($1, $2, $3)`,
          [parentId, o.type, o.remarks]
        )
      );

    // Insert credentials if any
    const credentialInserts = (credentials || [])
      .filter(c => c.application && c.username)
      .map(c =>
        client.query(
          `INSERT INTO application_credentials (request_id, application, username, password)
           VALUES ($1, $2, $3, $4)`,
          [parentId, c.application, c.username, c.password || null]
        )
      );

    await Promise.all([...appInserts, ...otherInserts, ...credentialInserts]);

    const statusLink = buildStatusLink(requestPublicToken);
    const emailStatuses = [];

    if (isCompletedByAdmin) {
      emailStatuses.push({
        status: 'skipped',
        recipient: null,
        details: 'Emails skipped because admin marked this manual request as completed',
      });

      await AuditLogService.logAction({
        adminId: req.user.id,
        action: 'EMAIL_SKIPPED',
        entityType: 'request',
        entityId: requestID,
        newValues: { reason: 'manual request marked completed by admin' },
        ipAddress: req.clientIp,
        userAgent: req.userAgent,
        details: `All emails skipped for manual request ${requestID} because it was marked completed by admin`,
      });
    } else {
      emailStatuses.push(await sendEmailWithAudit({
        action: 'EMAIL_SENT',
        entityType: 'request',
        entityId: requestID,
        recipient: normalizedAssociateEmail,
        skipReason: 'associate email not provided',
        ipAddress: req.clientIp,
        userAgent: req.userAgent,
        details: `Requester confirmation email for manual request ${requestID}`,
        mailOptions: normalizedAssociateEmail ? {
          from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
          to: normalizedAssociateEmail,
          subject: `Request Submitted Successfully (Ref: ${requestID})`,
          html: `
            <div style="max-width:600px;margin:auto;border:1px solid #ddd;border-radius:10px;padding:20px;font-family:Arial,sans-serif;background-color:#f9f9f9;">
              <div style="text-align:center;margin-bottom:20px;">
                <img src="cid:logo" alt="Company Logo" style="max-height:80px;">
              </div>
              <h2 style="text-align:center;color:#333;">Request Submitted</h2>
              <p>Hello <b>${associateName}</b>,</p>
              <p>Your access authorization request has been submitted successfully.</p>
              <p><strong>Request ID:</strong> ${requestID}</p>
              <div style="text-align:center;margin:30px 0;">
                <a href="${statusLink}" style="background-color:#B2892E;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;display:inline-block;">
                  Track Request Status
                </a>
              </div>
              <p>Thank you,<br/>MIS Department</p>
            </div>
          `,
          attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
        } : null,
      }));
    }

    // If approval status is set to approved, set the approval_date
    if (computedStatus === 'approved' || computedStatus === 'completed') {
      await client.query(
        `UPDATE requests
         SET status = $1, approval_date = $2
         WHERE id = $3`,
        [computedStatus, dateApprovedByManager || new Date().toISOString(), parentId]
      );
    } else if (!isCompletedByAdmin && normalizedManagerEmail) {
      if (!process.env.JWT_SECRET) {
        await AuditLogService.logAction({
          adminId: req.user.id,
          action: 'EMAIL_SKIPPED',
          entityType: 'request',
          entityId: requestID,
          newValues: { recipient: normalizedManagerEmail || null },
          ipAddress: req.clientIp,
          userAgent: req.userAgent,
          details: `Manager review email skipped for manual request ${requestID} because JWT_SECRET is not configured`
        });

        emailStatuses.push({ status: 'skipped', recipient: normalizedManagerEmail || null, details: 'JWT_SECRET is not configured' });
      } else {
        const token = jwt.sign(
          { requestID, type: 'manager_review' },
          process.env.JWT_SECRET,
          { expiresIn: '100d' }
        );

        const managerReviewLink = `${FRONTEND_BASE_URL}/managerReview/${token}`;
        emailStatuses.push(await sendEmailWithAudit({
          action: 'EMAIL_SENT',
          entityType: 'request',
          entityId: requestID,
          recipient: normalizedManagerEmail,
          ipAddress: req.clientIp,
          userAgent: req.userAgent,
          details: `Manager review email for manual request ${requestID}`,
          mailOptions: {
            from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
            to: normalizedManagerEmail,
            subject: `Pending Access Authorization Request (Ref: ${requestID})`,
            html: `
              <div style="max-width:600px;margin:auto;border:1px solid #ddd;border-radius:10px;padding:20px;font-family:Arial,sans-serif;background-color:#f9f9f9;">
                <div style="text-align:center;margin-bottom:20px;">
                  <img src="cid:logo" alt="Company Logo" style="max-height:80px;">
                </div>
                <h2 style="text-align:center;color:#333;">Access Authorization Request</h2>
                <p>Hello <b>${managerName}</b>,</p>
                <p>A manual access request for <b>${associateName}</b> has been created and is awaiting your approval.</p>
                <p><strong>Request ID:</strong> ${requestID}</p>
                <div style="text-align:center;margin:30px 0;">
                  <a href="${managerReviewLink}" style="background-color:#B2892E;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;display:inline-block;">Review Request</a>
                </div>
                <p>Thank you,<br/>MIS Department</p>
              </div>
            `,
            attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
          }
        }));
      }
    }

    await client.query('COMMIT');

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'CREATE',
      entityType: 'request',
      entityId: requestID,
      newValues: {
        associate_name: associateName,
        department,
        position,
        date_hired: dateHired,
        manager: managerName,
        requester_email: normalizedAssociateEmail || null,
        status: computedStatus,
        input_source: 'manual',
        credentials_done: isCompletedByAdmin,
        mis_personnel: misPerson ? parseInt(misPerson, 10) : req.user.id
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manual request ${requestID} created`
    });

    res.status(201).json({
      message: 'Record created successfully',
      requestID: requestID,
      request_id: requestID,
      request_public_token: requestPublicToken,
      emailStatuses,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error creating manual input record:', err);
    res.status(500).json({
      error: err.message || 'Failed to create record',
    });
  } finally {
    client.release();
  }
});

module.exports = router;
