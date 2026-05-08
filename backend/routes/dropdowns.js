const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');

// Get all dropdowns
router.get('/', auth, (req, res) => {
  res.json({ dropdowns: {} });
});

// Update dropdown
router.put('/:name', auth, (req, res) => {
  res.json({ message: 'Dropdown updated' });
});

module.exports = router;
