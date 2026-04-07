require('dotenv').config();
const express = require('express');
const router = express.Router();
const pool = require('../db');
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');

const transporter = nodemailer.createTransport({
  host: "mail.thebellevue.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const FRONTEND_BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const REQUEST_EXPIRY_DAYS = 7;

function getExpiryDate(completedAt) {
  if (!completedAt) return null;
  const expiry = new Date(completedAt);
  expiry.setDate(expiry.getDate() + REQUEST_EXPIRY_DAYS);
  return expiry;
}

function isExpired(completedAt) {
  const expiry = getExpiryDate(completedAt);
  return !!expiry && Date.now() > expiry.getTime();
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
    `SELECT application, username, password FROM application_credentials WHERE request_id = $1`,
    [numericId]
  );

  return {
    request: requestRow,
    applications: appResult.rows,
    others: otherResult.rows,
    credentials: credResult.rows,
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
    `SELECT application, username, password FROM application_credentials WHERE request_id = $1`,
    [id]
  );

  return {
    request: requestRow,
    applications: appResult.rows,
    others: otherResult.rows,
    credentials: credResult.rows,
  };
}

function sendRequesterCompletionEmail({ request, applications, others, credentials }) {
  if (!request.requester_email) {
    return Promise.resolve();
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

  return transporter.sendMail({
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



        <p style="margin-top:20px;">The completed request details will remain available for 7 days from completion.</p>
        <p>Thank you,<br/>MIS Department</p>
      </div>
    `,
    attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
  });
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
    if (request.status === 'completed' && isExpired(request.completed_at)) {
      return res.status(410).json({ error: 'This request tracker has expired' });
    }

    const expiresAt = request.status === 'completed' ? getExpiryDate(request.completed_at) : null;

    res.json({
      requestId: request.request_id,
      status: request.status,
      completedAt: request.completed_at,
      expiresAt: expiresAt ? expiresAt.toISOString() : null,
      detailsAvailable: request.status === 'completed' && !!request.completed_at && !isExpired(request.completed_at),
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

    if (request.status !== 'completed') {
      return res.status(409).json({ error: 'Request details are only available after MIS completion' });
    }

    if (isExpired(request.completed_at)) {
      return res.status(410).json({ error: 'This completed request is no longer available' });
    }

    res.json({
      ...request,
      applications,
      others,
      credentials,
      expiresAt: getExpiryDate(request.completed_at)?.toISOString() ?? null,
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
    const numericId = requestRow.id;

    const appResult = await pool.query(
      `SELECT application, permission, remarks FROM application_requests WHERE request_id = $1`,
      [numericId]
    );
    const otherResult = await pool.query(
      `SELECT type, remarks FROM other_requests WHERE request_id = $1`,
      [numericId]
    );

    res.json({ ...requestRow, applications: appResult.rows, others: otherResult.rows });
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
      `SELECT id, associate_name FROM requests WHERE request_id = $1`,
      [requestID]
    );
    if (!rowResult.rows.length) return res.status(404).json({ error: 'Request not found' });

    const { id: numericId, associate_name: associateName } = rowResult.rows[0];

    await pool.query(
      `UPDATE requests
       SET status = $1, manager_comment = $2, approval_date = NOW(), archived = $3
       WHERE id = $4`,
      [status, comment, status === 'declined', numericId]
    );

    if (approved) {
      try {
        const adminResult = await pool.query(`SELECT id, email, name FROM admins`);
        for (const admin of adminResult.rows) {
          const adminToken = jwt.sign(
            { requestID, adminId: admin.id },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
          );

          await transporter.sendMail({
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
                  <a href="${process.env.BASE_URL}/mis/${adminToken}" style="background-color:#B2892E;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;display:inline-block;">Review Request</a>
                </div>
                <hr style="border:none;border-top:1px solid #ccc;margin:20px 0;">
                <small>Request ID: ${requestID}</small>
              </div>
            `,
            attachments: [{ filename: 'logo.png', path: './public/logo.png', cid: 'logo' }]
          });
        }
      } catch (emailErr) {
        console.error('Failed to send email to admins:', emailErr);
      }
    }

    const updatedResult = await pool.query(
      `SELECT status, manager_comment FROM requests WHERE id = $1`,
      [numericId]
    );

    res.json({ message: `Request has been ${status}`, ...updatedResult.rows[0] });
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
      `SELECT application, username, password FROM application_credentials WHERE request_id = $1`,
      [numericId]
    );
    const adminResult = await pool.query(
      `SELECT id, name, email FROM admins ORDER BY name ASC`
    );

    res.json({
      ...requestRow,
      applications: appResult.rows,
      others: otherResult.rows,
      credentials: credResult.rows,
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
    await client.query('BEGIN');

    const rowResult = await client.query(
      `SELECT id FROM requests WHERE request_id = $1`,
      [requestID]
    );
    if (!rowResult.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: "Request not found" });
    }

    const numericId = rowResult.rows[0].id;

    for (const cred of credentials) {
      await client.query(
        `INSERT INTO application_credentials (request_id, application, username, password)
         VALUES ($1, $2, $3, $4)`,
        [numericId, cred.application, cred.username, cred.password]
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
        await sendRequesterCompletionEmail(payload);
      }
    } catch (emailErr) {
      console.error('Failed to send requester completion email:', emailErr);
    }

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
  const {
    page = 1, limit = 10, search = "",
    sortField = "created_at", sortOrder = "desc",
    filterAccess = "", filterDepartment = "", filterDate = "",
    archived = "false",
  } = req.query;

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

  if (filterAccess) {
    if (filterAccess === "Others") {
      conditions.push(`r.id IN (SELECT request_id FROM other_requests)`);
    } else {
      conditions.push(`r.id IN (SELECT request_id FROM application_requests WHERE application = $${paramIndex})`);
      params.push(filterAccess);
      paramIndex++;
    }
  }

  if (filterDepartment) {
    conditions.push(`r.department = $${paramIndex}`);
    params.push(filterDepartment);
    paramIndex++;
  }

  if (filterDate) {
    conditions.push(`TO_CHAR(r.created_at, 'YYYY-MM') = $${paramIndex}`);
    params.push(filterDate);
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
    const credResult  = await pool.query(`SELECT application, username, password FROM application_credentials WHERE request_id = $1`, [id]);

    res.json({ ...request, applications: appResult.rows, others: otherResult.rows, credentials: credResult.rows });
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
    const result = await pool.query(
      `UPDATE requests SET archived = $1 WHERE id = $2 RETURNING id`,
      [archived, id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Request not found' });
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
    res.json({ message: 'Request deleted successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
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
      { expiresIn: "7d" }
    );

    res.json({ token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;