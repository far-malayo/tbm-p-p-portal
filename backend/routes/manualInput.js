require('dotenv').config();
const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const AuditLogService = require('../services/auditLog');

function normalizeManualStatus(approvalStatus) {
  const normalized = String(approvalStatus || '').trim().toLowerCase();

  if (normalized === 'completed') {
    return 'completed';
  }

  if (normalized === 'approved') {
    return 'approved';
  }

  return 'pending';
}

function getStatusDates({ status, dateApprovedByManager, dateAccessCreated }) {
  const approvalDate = status === 'approved' || status === 'completed'
    ? (dateApprovedByManager || new Date().toISOString())
    : null;

  const completedAt = status === 'completed'
    ? (dateAccessCreated || approvalDate || new Date().toISOString())
    : null;

  return { approvalDate, completedAt };
}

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

  const computedStatus = normalizeManualStatus(approvalStatus);
  const { approvalDate, completedAt } = getStatusDates({
    status: computedStatus,
    dateApprovedByManager,
    dateAccessCreated,
  });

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
        approvalDate,
        managerComment || null,
        misRemarks || null,
        completedAt,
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
    throw err;
  } finally {
    client.release();
  }
});

// PUT - Update a manual input record
router.put('/:id', auth, async (req, res) => {
  const { id } = req.params;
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

  const computedStatus = normalizeManualStatus(approvalStatus);
  const { approvalDate, completedAt } = getStatusDates({
    status: computedStatus,
    dateApprovedByManager,
    dateAccessCreated,
  });

  if (!associateName || !department || !position || !dateHired || !managerName) {
    return res.status(400).json({
      message: 'Missing required fields: associateName, department, position, dateHired, managerName',
    });
  }

  const client = await pool.connect();

  try {
    const beforeResult = await client.query(
      `SELECT id, request_id, input_source, associate_name, department, position, date_hired, manager,
              status, created_at, approval_date, completed_at, manager_comment, mis_remarks, mis_personnel
       FROM requests
       WHERE id = $1`,
      [id]
    );

    if (!beforeResult.rows.length) {
      return res.status(404).json({ message: 'Request not found' });
    }

    const before = beforeResult.rows[0];
    const source = String(before.input_source || '').trim().toLowerCase();
    if (source !== 'manual' && source !== 'manual input') {
      return res.status(400).json({ message: 'Only manual input requests can be edited' });
    }

    await client.query('BEGIN');

    await client.query(
      `UPDATE requests
       SET associate_name = $1,
           department = $2,
           position = $3,
           date_hired = $4,
           manager = $5,
           requester_email = NULL,
           status = $6,
           input_source = 'manual',
           mis_personnel = $7,
           created_at = $8,
           approval_date = $9,
           manager_comment = $10,
           mis_remarks = $11,
           completed_at = $12
       WHERE id = $13`,
      [
        associateName,
        department,
        position,
        dateHired,
        managerName,
        computedStatus,
        misPerson ? parseInt(misPerson, 10) : req.user.id,
        dateSubmitted || before.created_at || new Date().toISOString(),
        approvalDate,
        managerComment || null,
        misRemarks || null,
        completedAt,
        id,
      ]
    );

    await client.query('DELETE FROM application_requests WHERE request_id = $1', [id]);
    await client.query('DELETE FROM other_requests WHERE request_id = $1', [id]);

    const appInserts = (applications || [])
      .filter((a) => a && a.application)
      .map((a) => client.query(
        `INSERT INTO application_requests (request_id, application, permission, remarks)
         VALUES ($1, $2, $3, $4)`,
        [id, a.application, a.property || a.permission || null, a.remarks]
      ));

    const otherInserts = (others || [])
      .filter((o) => o && o.type)
      .map((o) => client.query(
        `INSERT INTO other_requests (request_id, type, remarks)
         VALUES ($1, $2, $3)`,
        [id, o.type, o.remarks]
      ));

    await Promise.all([...appInserts, ...otherInserts]);
    await client.query('COMMIT');

    const requestID = before.request_id || String(id);

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'UPDATE',
      entityType: 'request',
      entityId: requestID,
      oldValues: {
        associate_name: before.associate_name,
        department: before.department,
        position: before.position,
        date_hired: before.date_hired,
        manager: before.manager,
        status: before.status,
        created_at: before.created_at,
        approval_date: before.approval_date,
        completed_at: before.completed_at,
        manager_comment: before.manager_comment,
        mis_remarks: before.mis_remarks,
        mis_personnel: before.mis_personnel,
      },
      newValues: {
        associate_name: associateName,
        department,
        position,
        date_hired: dateHired,
        manager: managerName,
        status: computedStatus,
        created_at: dateSubmitted || before.created_at || new Date().toISOString(),
        approval_date: approvalDate,
        completed_at: completedAt,
        manager_comment: managerComment || null,
        mis_remarks: misRemarks || null,
        mis_personnel: misPerson ? parseInt(misPerson, 10) : req.user.id,
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manual request ${requestID} updated`,
    });

    res.json({
      message: 'Record updated successfully',
      requestID,
      request_id: requestID,
      request_public_token: before.request_public_token || null,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

module.exports = router;
