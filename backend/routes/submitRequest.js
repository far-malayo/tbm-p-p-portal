require('dotenv').config();
const express = require('express');
const router = express.Router();
const pool = require('../db');
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');

const transporter = nodemailer.createTransport({
  host: 'mail.thebellevue.com',
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

const FRONTEND_BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

function buildStatusLink(requestPublicToken) {
  return `${FRONTEND_BASE_URL}/request-status/${requestPublicToken}`;
}

function buildDetailsLink(requestPublicToken) {
  return `${FRONTEND_BASE_URL}/request-details/${requestPublicToken}`;
}

router.post('/', async (req, res) => {
  const {
    associateName,
    department,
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
         (request_id, associate_name, department, position, date_hired, manager, requester_email)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, request_public_token`,
      [requestID, associateName, department, position, dateHired, managerName, normalizedRequesterEmail || null]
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

    await client.query('COMMIT');

    const statusTrackerLink = buildStatusLink(requestPublicToken);
    const completedRequestLink = buildDetailsLink(requestPublicToken);
    const emailJobs = [];

    if (normalizedRequesterEmail) {
      emailJobs.push(
        transporter.sendMail({
          from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
          to: normalizedRequesterEmail,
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
                <a href="${statusTrackerLink}" style="background-color:#B2892E;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;display:inline-block;">
                  Track Request Status
                </a>
              </div>
              <p>This tracker will remain available until the request is completed. After MIS completion, the request details will stay available for 7 days.</p>
              <p>Thank you,<br/>MIS Department</p>
            </div>
          `,
          attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
        })
      );
    }

    if (managerEmail) {
      if (!process.env.JWT_SECRET) {
        console.error('JWT_SECRET is not configured. Manager review email will not be sent.');
      } else {
        const token = jwt.sign(
          { requestID, type: 'manager_review' },
          process.env.JWT_SECRET,
          { expiresIn: '7d' }
        );

        const managerReviewLink = `${FRONTEND_BASE_URL}/managerReview/${token}`;
        emailJobs.push(
          transporter.sendMail({
            from: `"TBM-MIS Access Authorization" <${process.env.EMAIL_USER}>`,
            to: managerEmail,
            subject: `New Access Authorization Request (Ref: ${requestID})`,
            html: `
              <div style="
                max-width: 600px;
                margin: auto;
                border: 1px solid #ddd;
                border-radius: 10px;
                padding: 20px;
                font-family: Arial, sans-serif;
                background-color: #f9f9f9;
              ">
                <div style="text-align: center; margin-bottom: 20px;">
                  <img src="cid:logo" alt="Company Logo" style="max-height: 80px;">
                </div>

                <h2 style="text-align: center; color: #333;">Access Authorization Request</h2>

                <p>Hello <b>${managerName}</b>,</p>
                <p>You have a new access request from <b>${associateName}</b>.</p>
                <p><strong>Request ID:</strong> ${requestID}</p>

                <div style="text-align: center; margin: 30px 0;">
                  <a href="${managerReviewLink}" style="
                    background-color: #B2892E;
                    color: white;
                    padding: 12px 24px;
                    text-decoration: none;
                    border-radius: 5px;
                    font-weight: bold;
                    display: inline-block;
                  ">
                    Review Request
                  </a>
                </div>

                <p>Thank you,<br/>MIS Department</p>
              </div>
            `,
            attachments: [
              {
                filename: 'logo.png',
                path: './public/logo.png',
                cid: 'logo'
              }
            ]
          })
        );
      }
    }

    await Promise.allSettled(emailJobs);

    res.json({
      message: 'Request saved successfully',
      requestID,
      statusTrackerLink,
      completedRequestLink,
    });

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Transaction error:', err);
    res.status(500).json({ message: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;