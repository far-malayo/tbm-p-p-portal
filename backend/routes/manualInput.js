require('dotenv').config();
const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const AuditLogService = require('../services/auditLog');

// POST - Create a manual input record
router.post('/', auth, async (req, res) => {
  const {
    associateName,
    department,
    position,
    dateHired,
    managerName,
    applications,
    others,
    approvalStatus,
    dateSubmitted,
    dateApprovedByManager,
    dateAccessCreated,
    managerComment,
    misRemarks,
    misPerson,
  } = req.body;

  const computedStatus = approvalStatus === 'approved' ? 'approved' : 'pending';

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
         requester_email, status, input_source, mis_personnel, created_at,
         approval_date, manager_comment, mis_remarks, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING id, request_public_token`,
      [
        requestID,
        associateName,
        department,
        position,
        dateHired,
        managerName,
        null,
        computedStatus,
        'manual',
        misPerson ? parseInt(misPerson) : req.user.id,
        dateSubmitted || new Date().toISOString(),
        computedStatus === 'approved'
          ? (dateApprovedByManager || new Date().toISOString())
          : null,
        managerComment || null,
        misRemarks || null,
        null,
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

    await Promise.all([...appInserts, ...otherInserts]);
    // If approval status is set to approved, set the approval_date
    if (computedStatus === 'approved') {
      await client.query(
        `UPDATE requests
         SET status = $1, approval_date = $2
         WHERE id = $3`,
        [computedStatus, dateApprovedByManager || new Date().toISOString(), parentId]
      );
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
        status: computedStatus,
        input_source: 'manual',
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
