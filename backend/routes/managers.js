const express = require("express");
const router = express.Router();
const pool = require("../db");
const auth = require("../middleware/auth");
const AuditLogService = require('../services/auditLog');

function parsePage(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeSortOrder(value) {
  return String(value || '').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
}

function normalizeText(value) {
  return String(value || '').trim();
}

// GET /api/managers/manager-emails — public (used by the Form page)
router.get("/manager-emails", async (req, res) => {
  const page = parsePage(req.query.page, 1);
  const limit = parsePage(req.query.limit, 10);
  const search = String(req.query.search || "");
  const sortField = String(req.query.sortField || "position");
  const sortOrder = normalizeSortOrder(req.query.sortOrder);
  const offset    = (page - 1) * limit;

  const validFields = ["position", "department", "property_employed", "managername", "email"];
  const orderField  = validFields.includes(sortField) ? sortField : "position";

  const searchParam = `%${search}%`;

  try {
    const countResult = await pool.query(
      `SELECT COUNT(*) AS total
       FROM manager_emails
       WHERE position ILIKE $1
          OR department ILIKE $2
          OR property_employed ILIKE $3
          OR managername ILIKE $4
          OR email ILIKE $5`,
      [searchParam, searchParam, searchParam, searchParam, searchParam]
    );

    const total = parseInt(countResult.rows[0].total, 10);

    const dataResult = await pool.query(
      `SELECT id, department, position, managername, email, property_employed, created_at
       FROM manager_emails
       WHERE position ILIKE $1
          OR property_employed ILIKE $2
          OR managername ILIKE $3
         OR email ILIKE $4
         OR department ILIKE $5
       ORDER BY ${orderField} ${sortOrder}
       LIMIT $6 OFFSET $7`,
      [searchParam, searchParam, searchParam, searchParam, searchParam, limit, offset]
    );

    res.json({ data: dataResult.rows, total });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// All routes below require auth (admin only)
router.use(auth);

// POST /api/managers/manager-emails
router.post("/manager-emails", async (req, res) => {
  const department = normalizeText(req.body.department);
  const position = normalizeText(req.body.position);
  const managername = normalizeText(req.body.managername);
  const email = normalizeText(req.body.email);
  const property_employed = normalizeText(req.body.property_employed);

  if (!position || !managername || !email || !property_employed) {
    return res.status(400).json({ error: "position, managername, email, and property_employed are required" });
  }

  try {
    const result = await pool.query(
      `INSERT INTO manager_emails (department, position, managername, email, property_employed)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [department || position, position, managername, email, property_employed]
    );

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'CREATE',
      entityType: 'manager_email',
      entityId: result.rows[0].id,
      newValues: { department: department || position, position, managername, email, property_employed },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manager email added for ${position}`
    });

    res.json({ message: "Manager email added", id: result.rows[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/managers/manager-emails/:id
router.put("/manager-emails/:id", async (req, res) => {
  const { id } = req.params;
  const department = normalizeText(req.body.department);
  const position = normalizeText(req.body.position);
  const managername = normalizeText(req.body.managername);
  const email = normalizeText(req.body.email);
  const property_employed = normalizeText(req.body.property_employed);

  if (!position || !managername || !email || !property_employed) {
    return res.status(400).json({ error: "position, managername, email, and property_employed are required" });
  }

  try {
    const previous = await pool.query(
      `SELECT department, position, managername, email, property_employed FROM manager_emails WHERE id = $1`,
      [id]
    );

    await pool.query(
      `UPDATE manager_emails
       SET department = $1, position = $2, managername = $3, email = $4, property_employed = $5
       WHERE id = $6`,
      [department || position, position, managername, email, property_employed, id]
    );

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'UPDATE',
      entityType: 'manager_email',
      entityId: id,
      oldValues: previous.rows[0] || null,
      newValues: { department: department || position, position, managername, email, property_employed },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manager email ${id} updated`
    });

    res.json({ message: "Manager email updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/managers/manager-emails/:id
router.delete("/manager-emails/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const previous = await pool.query(
      `SELECT department, position, managername, email, property_employed FROM manager_emails WHERE id = $1`,
      [id]
    );

    await pool.query(`DELETE FROM manager_emails WHERE id = $1`, [id]);

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'DELETE',
      entityType: 'manager_email',
      entityId: id,
      oldValues: previous.rows[0] || null,
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manager email ${id} deleted`
    });

    res.json({ message: "Manager email deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/managers/authorized-access-emails
router.get('/authorized-access-emails', async (req, res) => {
  const page = parsePage(req.query.page, 1);
  const limit = parsePage(req.query.limit, 10);
  const search = String(req.query.search || '');
  const sortField = String(req.query.sortField || 'name');
  const sortOrder = normalizeSortOrder(req.query.sortOrder);
  const offset = (page - 1) * limit;

  const validFields = ['name', 'department', 'position', 'email', 'property_employed'];
  const orderField = validFields.includes(sortField) ? sortField : 'name';
  const searchParam = `%${search}%`;

  try {
    const countResult = await pool.query(
      `SELECT COUNT(*) AS total
       FROM authorized_access_emails
       WHERE name ILIKE $1
          OR department ILIKE $2
          OR position ILIKE $3
          OR email ILIKE $4
          OR property_employed ILIKE $5`,
      [searchParam, searchParam, searchParam, searchParam, searchParam]
    );

    const total = parseInt(countResult.rows[0].total, 10);

    const dataResult = await pool.query(
      `SELECT id, name, department, position, email, property_employed, created_at
       FROM authorized_access_emails
       WHERE name ILIKE $1
          OR department ILIKE $2
          OR position ILIKE $3
          OR email ILIKE $4
          OR property_employed ILIKE $5
       ORDER BY ${orderField} ${sortOrder}
       LIMIT $6 OFFSET $7`,
      [searchParam, searchParam, searchParam, searchParam, searchParam, limit, offset]
    );

    res.json({ data: dataResult.rows, total });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/managers/authorized-access-emails
router.post('/authorized-access-emails', async (req, res) => {
  const name = normalizeText(req.body.name);
  const department = normalizeText(req.body.department);
  const position = normalizeText(req.body.position);
  const email = normalizeText(req.body.email);
  const property_employed = normalizeText(req.body.property_employed);

  if (!name || !position || !email || !property_employed) {
    return res.status(400).json({ error: 'name, position, email, and property_employed are required' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO authorized_access_emails (name, department, position, email, property_employed)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [name, department, position, email, property_employed]
    );

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'CREATE',
      entityType: 'authorized_access_email',
      entityId: result.rows[0].id,
      newValues: { name, department, position, email, property_employed },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Authorized access email added for ${name}`
    });

    res.json({ message: 'Authorized access email added', id: result.rows[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/managers/authorized-access-emails/:id
router.put('/authorized-access-emails/:id', async (req, res) => {
  const { id } = req.params;
  const name = normalizeText(req.body.name);
  const department = normalizeText(req.body.department);
  const position = normalizeText(req.body.position);
  const email = normalizeText(req.body.email);
  const property_employed = normalizeText(req.body.property_employed);

  if (!name || !position || !email || !property_employed) {
    return res.status(400).json({ error: 'name, position, email, and property_employed are required' });
  }

  try {
    const previous = await pool.query(
      `SELECT name, department, position, email, property_employed
       FROM authorized_access_emails
       WHERE id = $1`,
      [id]
    );

    await pool.query(
      `UPDATE authorized_access_emails
       SET name = $1, department = $2, position = $3, email = $4, property_employed = $5
       WHERE id = $6`,
      [name, department, position, email, property_employed, id]
    );

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'UPDATE',
      entityType: 'authorized_access_email',
      entityId: id,
      oldValues: previous.rows[0] || null,
      newValues: { name, department, position, email, property_employed },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Authorized access email ${id} updated`
    });

    res.json({ message: 'Authorized access email updated' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/managers/authorized-access-emails/:id
router.delete('/authorized-access-emails/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const previous = await pool.query(
      `SELECT name, department, position, email, property_employed
       FROM authorized_access_emails
       WHERE id = $1`,
      [id]
    );

    await pool.query(`DELETE FROM authorized_access_emails WHERE id = $1`, [id]);

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'DELETE',
      entityType: 'authorized_access_email',
      entityId: id,
      oldValues: previous.rows[0] || null,
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Authorized access email ${id} deleted`
    });

    res.json({ message: 'Authorized access email deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;