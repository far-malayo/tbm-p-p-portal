const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');

// Create manual input
router.post('/', auth, (req, res) => {
  res.json({ message: 'Manual input created' });
});

// Get all manual inputs
router.get('/', auth, (req, res) => {
  res.json({ inputs: [] });
});

module.exports = router;
