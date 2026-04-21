require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const authRoutes     = require('./routes/auth');
const submitRequestRoutes  = require('./routes/submitRequest');
const requestRoutes  = require('./routes/requests');
const managerRoutes  = require('./routes/managers');
const adminRoutes = require('./routes/admins');
const dropdownRoutes = require('./routes/dropdowns');
const manualInputRoutes = require('./routes/manualInput');
const authMiddleware = require('./middleware/auth');
const requestMetadata = require('./middleware/requestMetadata');
const sanitizeServerErrors = require('./middleware/sanitizeServerErrors');
const errorHandler = require('./middleware/errorHandler');
const { verifyCsrfToken } = require('./middleware/csrf');
const auditLogsRoutes = require('./routes/auditLogs');
const pool = require('./db');

const app = express();

const allowedOrigins = [
  process.env.FRONTEND_URL,
  process.env.BASE_URL,
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000'
].filter(Boolean);

app.use(express.json());
app.use(cookieParser());
app.use(verifyCsrfToken);
app.use(requestMetadata);
app.use(sanitizeServerErrors);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked for origin ${origin}`));
  },
  credentials: true
}));

// Public routes
app.use('/api/auth',     authRoutes);
app.use('/api/submitRequests', submitRequestRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/managers', managerRoutes);
app.use('/api/admins', adminRoutes);
app.use('/api/dropdowns', dropdownRoutes);
app.use('/api/manual-input', manualInputRoutes);
app.use('/api/audit-logs', auditLogsRoutes);

app.use(errorHandler);

const PORT = process.env.PORT || 5000;

async function ensureSchemaCompatibility() {
  await pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
  await pool.query('ALTER TABLE admins ADD COLUMN IF NOT EXISTS property_employed TEXT;');
  await pool.query('ALTER TABLE manager_emails ADD COLUMN IF NOT EXISTS property_employed TEXT;');
  await pool.query('ALTER TABLE manager_emails ADD COLUMN IF NOT EXISTS position TEXT;');
  await pool.query("UPDATE manager_emails SET position = COALESCE(NULLIF(TRIM(position), ''), department) WHERE position IS NULL OR TRIM(position) = '';");
  await pool.query('ALTER TABLE manager_emails ALTER COLUMN position SET NOT NULL;');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS requester_email TEXT;');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS request_public_token TEXT;');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS property_employed TEXT;');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS manager_comment TEXT;');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS approved_by_email TEXT;');
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS approved_by_name TEXT;');
  await pool.query("ALTER TABLE requests ADD COLUMN IF NOT EXISTS forwarding_status TEXT NOT NULL DEFAULT 'none' CHECK (forwarding_status IN ('none', 'forwarded', 'returned'));");
  await pool.query('ALTER TABLE requests ADD COLUMN IF NOT EXISTS original_mis_personnel BIGINT REFERENCES admins(id) ON DELETE SET NULL;');
  await pool.query(`CREATE TABLE IF NOT EXISTS request_forwardings (
    id BIGSERIAL PRIMARY KEY,
    request_id BIGINT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    from_admin_id BIGINT NOT NULL REFERENCES admins(id) ON DELETE RESTRICT,
    to_admin_id BIGINT NOT NULL REFERENCES admins(id) ON DELETE RESTRICT,
    to_property_employed TEXT,
    forward_scope TEXT NOT NULL DEFAULT 'whole' CHECK (forward_scope IN ('whole', 'selected')),
    selected_applications TEXT[] NOT NULL DEFAULT '{}',
    selected_others TEXT[] NOT NULL DEFAULT '{}',
    forward_message TEXT,
    return_message TEXT,
    returned_by_admin_id BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'forwarded' CHECK (status IN ('forwarded', 'returned')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    returned_at TIMESTAMPTZ
  );`);
  await pool.query('ALTER TABLE request_forwardings ADD COLUMN IF NOT EXISTS to_property_employed TEXT;');
  await pool.query('ALTER TABLE request_forwardings ADD COLUMN IF NOT EXISTS returned_by_admin_id BIGINT REFERENCES admins(id) ON DELETE SET NULL;');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_request_forwardings_request_id ON request_forwardings(request_id);');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_request_forwardings_to_admin_id ON request_forwardings(to_admin_id);');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_request_forwardings_to_property_employed ON request_forwardings(to_property_employed);');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_request_forwardings_status ON request_forwardings(status);');
  await pool.query(`CREATE TABLE IF NOT EXISTS authorized_access_emails (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    department TEXT,
    position TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    property_employed TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`);
  await pool.query('CREATE INDEX IF NOT EXISTS idx_authorized_access_emails_name ON authorized_access_emails(name);');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_authorized_access_emails_department ON authorized_access_emails(department);');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_authorized_access_emails_position ON authorized_access_emails(position);');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_authorized_access_emails_property_employed ON authorized_access_emails(property_employed);');
  await pool.query("UPDATE requests SET request_public_token = encode(gen_random_bytes(32), 'hex') WHERE request_public_token IS NULL;");
  await pool.query("ALTER TABLE requests ALTER COLUMN request_public_token SET DEFAULT encode(gen_random_bytes(32), 'hex');");
  await pool.query('ALTER TABLE requests ALTER COLUMN request_public_token SET NOT NULL;');
}

async function bootstrap() {
  try {
    await ensureSchemaCompatibility();
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  } catch (err) {
    console.error('Failed to start backend due to schema compatibility error:', err);
    process.exit(1);
  }
}

bootstrap();