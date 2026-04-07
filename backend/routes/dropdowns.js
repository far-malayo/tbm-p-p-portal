const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');

const VALID_CATEGORIES = ['application', 'property', 'department', 'other'];
const DEFAULT_VALUES = {
  application: [
    'OPERA',
    'DELPHI',
    'SUN SYSTEM',
    'VISION FOR SUN',
    'VISION FOR OPERA',
    'MATERIALS CONTROL',
    'MICROS POS',
  ],
  property: [
    'Bellevue Manila',
    'Bellevue Bohol',
    'B Hotel Alabang',
    'B Hotel QC',
  ],
  department: [
    'Housekeeping',
    'Front Office',
    'Security',
    'Human Resources',
    'Reservations',
    'Executive Office',
    'Room Sales',
    'Event Sales',
    'Engineering',
    'F&B Service',
    'F&B Kitchen',
    'Qsina',
    'Phoenix Court',
    'IRD',
    'Poolside',
    'JSG',
    'Vuebar',
    'Banquet',
    'Bellesoft',
    'Marcomm',
    'Finance',
    'RPJ Audit',
    'Purchasing',
    'MIS',
  ],
  other: [
    'Email Address',
    'Internet Access in Workstation',
    'Laptop / Desktop',
    'Others',
  ],
};

let initialized = false;

async function ensureDropdownTable() {
  if (initialized) return;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS dropdown_options (
      id BIGSERIAL PRIMARY KEY,
      category TEXT NOT NULL CHECK (category IN ('application', 'property', 'department', 'other')),
      value TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_dropdown_options_category_value UNIQUE (category, value)
    )
  `);

  await pool.query(`
    ALTER TABLE dropdown_options
    DROP CONSTRAINT IF EXISTS dropdown_options_category_check
  `);

  await pool.query(`
    ALTER TABLE dropdown_options
    ADD CONSTRAINT dropdown_options_category_check
    CHECK (category IN ('application', 'property', 'department', 'other'))
  `);

  for (const category of VALID_CATEGORIES) {
    const values = DEFAULT_VALUES[category];
    for (const value of values) {
      await pool.query(
        `INSERT INTO dropdown_options (category, value)
         VALUES ($1, $2)
         ON CONFLICT (category, value) DO NOTHING`,
        [category, value]
      );
    }
  }

  initialized = true;
}

function normalizeCategory(input) {
  return String(input || '').trim().toLowerCase();
}

function normalizeValue(input) {
  return String(input || '').trim();
}

// Public endpoint used by the form page
router.get('/', async (_req, res) => {
  try {
    await ensureDropdownTable();

    const result = await pool.query(
      `SELECT id, category, value
       FROM dropdown_options
       ORDER BY category ASC, value ASC`
    );

    const grouped = { application: [], property: [], department: [], other: [] };
    for (const row of result.rows) {
      grouped[row.category].push({ id: row.id, value: row.value });
    }

    res.json(grouped);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// All admin mutations and management reads require auth
router.use(auth);

// GET /api/dropdowns/manage
router.get('/manage', async (_req, res) => {
  try {
    await ensureDropdownTable();

    const result = await pool.query(
      `SELECT id, category, value, created_at
       FROM dropdown_options
       ORDER BY category ASC, value ASC`
    );

    res.json({ data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/dropdowns
router.post('/', async (req, res) => {
  try {
    await ensureDropdownTable();

    const category = normalizeCategory(req.body.category);
    const value = normalizeValue(req.body.value);

    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }
    if (!value) {
      return res.status(400).json({ error: 'Value is required' });
    }

    const result = await pool.query(
      `INSERT INTO dropdown_options (category, value)
       VALUES ($1, $2)
       RETURNING id, category, value, created_at`,
      [category, value]
    );

    res.json({ message: 'Dropdown option added', item: result.rows[0] });
  } catch (err) {
    console.error(err);
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Option already exists in this category' });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/dropdowns/:id
router.put('/:id', async (req, res) => {
  try {
    await ensureDropdownTable();

    const id = Number(req.params.id);
    const category = normalizeCategory(req.body.category);
    const value = normalizeValue(req.body.value);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }
    if (!value) {
      return res.status(400).json({ error: 'Value is required' });
    }

    const result = await pool.query(
      `UPDATE dropdown_options
       SET category = $1, value = $2
       WHERE id = $3
       RETURNING id, category, value, created_at`,
      [category, value, id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Dropdown option not found' });
    }

    res.json({ message: 'Dropdown option updated', item: result.rows[0] });
  } catch (err) {
    console.error(err);
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Option already exists in this category' });
    }
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/dropdowns/:id
router.delete('/:id', async (req, res) => {
  try {
    await ensureDropdownTable();

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid id' });
    }

    const result = await pool.query(
      `DELETE FROM dropdown_options
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Dropdown option not found' });
    }

    res.json({ message: 'Dropdown option deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
