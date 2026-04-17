const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const bcrypt = require('bcrypt');
const AuditLogService = require('../services/auditLog');

// CREATE ADMIN
router.post('/', async (req, res) => {
  const { name, email, username, password, role, property_employed } = req.body;

  if (!name || !email || !username || !password || !property_employed) {
    return res.status(400).json({ error: "name, email, username, password, and property employed are required" });
  }

  try {
    const countResult = await pool.query(`SELECT COUNT(*) AS total FROM admins`);
    const adminCount  = parseInt(countResult.rows[0].total);

    if (adminCount > 0) {
      const token = req.cookies?.token;

      if (!token) {
        return res.status(401).json({ error: "Unauthorized. Please log in." });
      }

      const jwt = require("jsonwebtoken");
      let decoded;

      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
      } catch {
        return res.status(401).json({ error: "Invalid or expired session." });
      }

      if (decoded.role !== "superadmin") {
        return res.status(403).json({ error: "Only superadmins can create admins" });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO admins (name, email, username, password, role, property_employed)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, username, role, property_employed, created_at`,
      [name, email, username, hashedPassword, role || "admin", property_employed]
    );

    const newAdmin = result.rows[0];

    // Log the admin creation
    if (adminCount > 0) {
      const token = req.cookies?.token;
      const jwt = require("jsonwebtoken");
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      await AuditLogService.logAction({
        adminId: decoded.id,
        action: 'CREATE',
        entityType: 'admin',
        entityId: newAdmin.id,
        newValues: {
          name: newAdmin.name,
          email: newAdmin.email,
          username: newAdmin.username,
          role: newAdmin.role,
          property_employed: newAdmin.property_employed
        },
        ipAddress: req.clientIp,
        userAgent: req.userAgent,
        details: `Admin ${newAdmin.username} created`
      });
    }

    res.status(201).json({ message: "Admin created", admin: newAdmin });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ALL BELOW REQUIRE AUTH
router.use(auth);

// GET ALL ADMINS (SUPERADMIN ONLY)
router.get("/", async (req, res) => {
  if (req.user.role !== "superadmin") {
    return res.status(403).json({ error: "Forbidden" });
  }

  const result = await pool.query(
    `SELECT id, name, email, username, role, property_employed, created_at FROM admins`
  );

  res.json(result.rows);
});

// UPDATE ADMIN
router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { name, email, username, password, role, property_employed } = req.body;

  if (req.user.role !== "superadmin" && req.user.id != id) {
    return res.status(403).json({ error: "You can only edit your own account" });
  }

  let passwordClause = "";
  const params = [name, email, username, role || "admin", property_employed || ""];

  if (password) {
    const hashedPassword = await bcrypt.hash(password, 10);
    passwordClause = ", password = $6";
    params.push(hashedPassword);
  }

  params.push(id);
  const idIndex = params.length;

  const result = await pool.query(
    `UPDATE admins
     SET name = $1, email = $2, username = $3, role = $4, property_employed = $5${passwordClause}
     WHERE id = $${idIndex}
     RETURNING id, name, email, username, role, property_employed, created_at`,
    params
  );

  const updatedAdmin = result.rows[0];

  // Log the admin update
  await AuditLogService.logAction({
    adminId: req.user.id,
    action: 'UPDATE',
    entityType: 'admin',
    entityId: updatedAdmin.id,
    newValues: {
      name: updatedAdmin.name,
      email: updatedAdmin.email,
      username: updatedAdmin.username,
      role: updatedAdmin.role,
      property_employed: updatedAdmin.property_employed
    },
    ipAddress: req.clientIp,
    userAgent: req.userAgent,
    details: `Admin ${updatedAdmin.username} updated`
  });

  res.json({ message: "Admin updated", admin: updatedAdmin });
});

// DELETE ADMIN (SUPERADMIN ONLY)
router.delete("/:id", async (req, res) => {
  if (req.user.role !== "superadmin") {
    return res.status(403).json({ error: "Forbidden" });
  }

  // Get admin details before deletion for audit log
  const adminResult = await pool.query(
    `SELECT id, name, email, username, property_employed FROM admins WHERE id = $1`,
    [req.params.id]
  );

  const deletedAdmin = adminResult.rows[0];

  await pool.query(`DELETE FROM admins WHERE id = $1`, [req.params.id]);

  // Log the admin deletion
  if (deletedAdmin) {
    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'DELETE',
      entityType: 'admin',
      entityId: deletedAdmin.id,
      oldValues: {
        name: deletedAdmin.name,
        email: deletedAdmin.email,
        username: deletedAdmin.username,
        property_employed: deletedAdmin.property_employed
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: `Admin ${deletedAdmin.username} deleted`
    });
  }

  res.json({ message: "Admin deleted" });
});

module.exports = router;