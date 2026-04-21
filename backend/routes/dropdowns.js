const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');

const VALID_CATEGORIES = ['application', 'property', 'department', 'other'];
const DEFAULT_PROPERTY_VALUE = 'Bellevue Manila';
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

function normalizeBoolean(input) {
  return input === true || input === 'true' || input === 1 || input === '1';
}

async function ensurePropertyDefault(client = pool) {
  const result = await client.query(
    `SELECT id, value
       FROM dropdown_options
      WHERE category = 'property'
      ORDER BY is_default DESC, CASE WHEN value = $1 THEN 0 ELSE 1 END ASC, value ASC, id ASC
      LIMIT 1`,
    [DEFAULT_PROPERTY_VALUE]
  );

  if (!result.rows.length) {
    return;
  }

  await client.query(
    `UPDATE dropdown_options
        SET is_default = CASE WHEN id = $1 THEN TRUE ELSE FALSE END
      WHERE category = 'property'`,
    [result.rows[0].id]
  );
}

async function ensureDropdownTable() {
  if (initialized) return;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS dropdown_options (
      id BIGSERIAL PRIMARY KEY,
      category TEXT NOT NULL CHECK (category IN ('application', 'property', 'department', 'other')),
      value TEXT NOT NULL,
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_dropdown_options_category_value UNIQUE (category, value)
    )
  `);

  await pool.query(`
    ALTER TABLE dropdown_options
    ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE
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

  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_dropdown_options_property_default
    ON dropdown_options (category)
    WHERE category = 'property' AND is_default
  `);

  for (const category of VALID_CATEGORIES) {
    const values = DEFAULT_VALUES[category];
    for (const value of values) {
      const isDefault = category === 'property' && value === DEFAULT_PROPERTY_VALUE;
      await pool.query(
        `INSERT INTO dropdown_options (category, value, is_default)
         VALUES ($1, $2, $3)
         ON CONFLICT (category, value) DO NOTHING`,
        [category, value, isDefault]
      );
    }
  }

  await ensurePropertyDefault(pool);

  initialized = true;
}

function normalizeCategory(input) {
  return String(input || '').trim().toLowerCase();
}

function normalizeValue(input) {
  return String(input || '').trim();
}

router.get('/', async (_req, res) => {
  try {
    await ensureDropdownTable();

    const result = await pool.query(
      `SELECT id, category, value, is_default
       FROM dropdown_options
       ORDER BY category ASC, is_default DESC, value ASC`
    );

    const grouped = { application: [], property: [], department: [], other: [] };
    for (const row of result.rows) {
      grouped[row.category].push({ id: row.id, value: row.value, is_default: row.is_default });
    }

    res.json(grouped);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

router.use(auth);

// GET /api/dropdowns/manage
router.get('/manage', async (_req, res) => {
  try {
    await ensureDropdownTable();

    const result = await pool.query(
      `SELECT id, category, value, is_default, created_at
       FROM dropdown_options
       ORDER BY category ASC, is_default DESC, value ASC`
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
    const isDefault = category === 'property' ? normalizeBoolean(req.body.is_default) : false;

    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }
    if (!value) {
      return res.status(400).json({ error: 'Value is required' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      if (isDefault) {
        await client.query(`UPDATE dropdown_options SET is_default = FALSE WHERE category = 'property'`);
      }

      const result = await client.query(
        `INSERT INTO dropdown_options (category, value, is_default)
         VALUES ($1, $2, $3)
         RETURNING id, category, value, is_default, created_at`,
        [category, value, isDefault]
      );

      await ensurePropertyDefault(client);
      await client.query('COMMIT');

      res.json({ message: 'Dropdown option added', item: result.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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
    const isDefault = category === 'property' ? normalizeBoolean(req.body.is_default) : false;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }
    if (!value) {
      return res.status(400).json({ error: 'Value is required' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      if (isDefault) {
        await client.query(`UPDATE dropdown_options SET is_default = FALSE WHERE category = 'property'`);
      }

      const result = await client.query(
        `UPDATE dropdown_options
         SET category = $1, value = $2, is_default = $3
         WHERE id = $4
         RETURNING id, category, value, is_default, created_at`,
        [category, value, isDefault, id]
      );

      if (!result.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Dropdown option not found' });
      }

      await ensurePropertyDefault(client);
      await client.query('COMMIT');

      res.json({ message: 'Dropdown option updated', item: result.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `DELETE FROM dropdown_options
         WHERE id = $1
         RETURNING id`,
        [id]
      );

      if (!result.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Dropdown option not found' });
      }

      await ensurePropertyDefault(client);
      await client.query('COMMIT');

      res.json({ message: 'Dropdown option deleted' });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
