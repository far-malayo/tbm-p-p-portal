const express = require('express');
const router = express.Router();
const pool = require('../db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');
const AuditLogService = require('../services/auditLog');
const { issueCsrfToken, clearCsrfToken } = require('../middleware/csrf');

// GET CURRENT USER
router.get('/me', auth, async (req, res) => {
  try {
    if (!req.cookies?.csrfToken) {
      issueCsrfToken(res);
    }

    const result = await pool.query(
      `SELECT id, name, email, username, role, property_employed, created_at
       FROM admins WHERE id = $1`,
      [req.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    throw err;
  }
});

// LOGIN
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM admins WHERE username = $1',
      [username]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const admin = result.rows[0];
    const valid = await bcrypt.compare(password, admin.password);

    if (!valid) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: admin.id, username: admin.username, role: admin.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax'
    });
    issueCsrfToken(res);

    // Log the login action
    await AuditLogService.logAction({
      adminId: admin.id,
      action: 'LOGIN',
      entityType: 'admin',
      entityId: admin.id,
      newValues: {
        username: admin.username,
        email: admin.email,
        role: admin.role,
        property_employed: admin.property_employed
      },
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: 'Admin logged in successfully'
    });

    // Return token + user so MISReview can store it in state
    res.json({
      message: 'Login successful',
      token,
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        username: admin.username,
        role: admin.role,
        property_employed: admin.property_employed,
      }
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// LOGOUT
router.post('/logout', auth, async (req, res) => {
  try {
    // Log the logout action
    await AuditLogService.logAction({
      adminId: req.user.id,
      action: 'LOGOUT',
      entityType: 'admin',
      entityId: req.user.id,
      ipAddress: req.clientIp,
      userAgent: req.userAgent,
      details: 'Admin logged out'
    });
  } catch (err) {
    console.error('Error logging logout:', err);
    // Don't fail logout due to audit logging error
  }

  res.clearCookie('token');
  clearCsrfToken(res);
  res.json({ message: 'Logged out' });
});

router.get('/csrf-token', auth, (req, res) => {
  const csrfToken = issueCsrfToken(res);
  res.json({ csrfToken });
});

module.exports = router;