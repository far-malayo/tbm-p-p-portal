const express = require("express");
const router = express.Router();
const pool = require("../db");
const auth = require("../middleware/auth");
const AuditLogService = require('../services/auditLog');

// GET /api/managers/manager-emails — public (used by the Form page)
router.get("/manager-emails", async (req, res) => {
  const page      = parseInt(req.query.page)  || 1;
  const limit     = parseInt(req.query.limit) || 10;
  const search    = req.query.search          || "";
  const sortField = req.query.sortField       || "department";
  const sortOrder = req.query.sortOrder === "desc" ? "DESC" : "ASC";
  const offset    = (page - 1) * limit;

  const validFields = ["department", "property_employed", "managername", "email"];
  const orderField  = validFields.includes(sortField) ? sortField : "department";

  const searchParam = `%${search}%`;

  try {
    const countResult = await pool.query(
      `SELECT COUNT(*) AS total
       FROM manager_emails
       WHERE department ILIKE $1
          OR property_employed ILIKE $2
          OR managername ILIKE $3
          OR email ILIKE $4`,
      [searchParam, searchParam, searchParam, searchParam]
    );

    const total = parseInt(countResult.rows[0].total);

    const dataResult = await pool.query(
      `SELECT *
       FROM manager_emails
       WHERE department ILIKE $1
         OR property_employed ILIKE $2
         OR managername ILIKE $3
         OR email ILIKE $4
       ORDER BY ${orderField} ${sortOrder}
       LIMIT $5 OFFSET $6`,
      [searchParam, searchParam, searchParam, searchParam, limit, offset]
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
  const { department, managername, email, property_employed } = req.body;

  try {
    const result = await pool.query(
      `INSERT INTO manager_emails (department, managername, email, property_employed)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [department, managername, email, property_employed]
    );

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'CREATE',
      entityType: 'manager_email',
      entityId: result.rows[0].id,
      newValues: { department, managername, email, property_employed },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Manager email added for ${department}`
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
  const { department, managername, email, property_employed } = req.body;

  try {
    const previous = await pool.query(
      `SELECT department, managername, email, property_employed FROM manager_emails WHERE id = $1`,
      [id]
    );

    await pool.query(
      `UPDATE manager_emails
       SET department = $1, managername = $2, email = $3, property_employed = $4
       WHERE id = $5`,
      [department, managername, email, property_employed, id]
    );

    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'UPDATE',
      entityType: 'manager_email',
      entityId: id,
      oldValues: previous.rows[0] || null,
      newValues: { department, managername, email, property_employed },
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
      `SELECT department, managername, email, property_employed FROM manager_emails WHERE id = $1`,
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

module.exports = router;