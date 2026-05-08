const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');

// Get all requests
router.get('/', auth, (req, res) => {
  res.json({ requests: [] });
});

// Get request by ID
router.get('/:id', auth, (req, res) => {
  res.json({ request: null });
});

// Get filter options
router.get('/requests/filter-options', auth, (req, res) => {
  res.json({ success: true });
});

module.exports = router;
