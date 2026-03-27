const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');
const bcrypt = require('bcrypt');

// CREATE ADMIN
router.post('/', async (req, res) => {
  const { name, email, username, password, role } = req.body;

  if (!name || !email || !username || !password) {
    return res.status(400).json({ error: "name, email, username, and password are required" });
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
      `INSERT INTO admins (name, email, username, password, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, email, username, role, created_at`,
      [name, email, username, hashedPassword, role || "admin"]
    );

    res.status(201).json({ message: "Admin created", admin: result.rows[0] });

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
    `SELECT id, name, email, username, role, created_at FROM admins`
  );

  res.json(result.rows);
});

// UPDATE ADMIN
router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { name, email, username, password, role } = req.body;

  if (req.user.role !== "superadmin" && req.user.id != id) {
    return res.status(403).json({ error: "You can only edit your own account" });
  }

  let passwordClause = "";
  const params = [name, email, username, role || "admin"];

  if (password) {
    const hashedPassword = await bcrypt.hash(password, 10);
    passwordClause = ", password = $5";
    params.push(hashedPassword);
  }

  params.push(id);
  const idIndex = params.length;

  const result = await pool.query(
    `UPDATE admins
     SET name = $1, email = $2, username = $3, role = $4${passwordClause}
     WHERE id = $${idIndex}
     RETURNING id, name, email, username, role, created_at`,
    params
  );

  res.json({ message: "Admin updated", admin: result.rows[0] });
});

// DELETE ADMIN (SUPERADMIN ONLY)
router.delete("/:id", async (req, res) => {
  if (req.user.role !== "superadmin") {
    return res.status(403).json({ error: "Forbidden" });
  }

  await pool.query(`DELETE FROM admins WHERE id = $1`, [req.params.id]);
  res.json({ message: "Admin deleted" });
});

module.exports = router;