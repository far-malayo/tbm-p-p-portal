CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS admins (
	id BIGSERIAL PRIMARY KEY,
	name TEXT NOT NULL,
	email TEXT NOT NULL UNIQUE,
	username TEXT NOT NULL UNIQUE,
	password TEXT NOT NULL,
	role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
	property_employed TEXT,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS manager_emails (
	id BIGSERIAL PRIMARY KEY,
	department TEXT NOT NULL,
	position TEXT NOT NULL,
	managername TEXT NOT NULL,
	email TEXT NOT NULL,
	property_employed TEXT,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT uq_manager_emails_department_email UNIQUE (department, email)
);

CREATE TABLE IF NOT EXISTS requests (
	id BIGSERIAL PRIMARY KEY,
	request_id TEXT NOT NULL UNIQUE,
	associate_name TEXT NOT NULL,
	department TEXT NOT NULL,
	property_employed TEXT,
	position TEXT NOT NULL,
	date_hired DATE,
	manager TEXT NOT NULL,
	requester_email TEXT,
	request_public_token TEXT,
	status TEXT NOT NULL DEFAULT 'pending'
		CHECK (status IN ('pending', 'approved', 'declined', 'completed')),
	manager_comment TEXT,
	approval_date TIMESTAMPTZ,
	mis_personnel BIGINT REFERENCES admins(id) ON DELETE SET NULL,
	mis_remarks TEXT,
	completed_at TIMESTAMPTZ,
	archived BOOLEAN NOT NULL DEFAULT FALSE,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS application_requests (
	id BIGSERIAL PRIMARY KEY,
	request_id BIGINT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
	application TEXT NOT NULL,
	permission TEXT,
	remarks TEXT,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS other_requests (
	id BIGSERIAL PRIMARY KEY,
	request_id BIGINT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
	type TEXT NOT NULL,
	remarks TEXT,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS request_forwardings (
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
);

CREATE TABLE IF NOT EXISTS authorized_access_emails (
	id BIGSERIAL PRIMARY KEY,
	name TEXT NOT NULL,
	department TEXT,
	position TEXT NOT NULL,
	email TEXT NOT NULL UNIQUE,
	property_employed TEXT,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dropdown_options (
	id BIGSERIAL PRIMARY KEY,
	category TEXT NOT NULL CHECK (category IN ('application', 'property', 'department', 'other')),
	value TEXT NOT NULL,
	is_default BOOLEAN NOT NULL DEFAULT FALSE,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	CONSTRAINT uq_dropdown_options_category_value UNIQUE (category, value)
);

CREATE INDEX IF NOT EXISTS idx_admins_username ON admins(username);
CREATE INDEX IF NOT EXISTS idx_admins_role ON admins(role);
CREATE INDEX IF NOT EXISTS idx_admins_property_employed ON admins(property_employed);

CREATE INDEX IF NOT EXISTS idx_manager_emails_department ON manager_emails(department);
CREATE INDEX IF NOT EXISTS idx_manager_emails_position ON manager_emails(position);
CREATE INDEX IF NOT EXISTS idx_manager_emails_email ON manager_emails(email);
CREATE INDEX IF NOT EXISTS idx_manager_emails_property_employed ON manager_emails(property_employed);

CREATE INDEX IF NOT EXISTS idx_authorized_access_emails_name ON authorized_access_emails(name);
CREATE INDEX IF NOT EXISTS idx_authorized_access_emails_department ON authorized_access_emails(department);
CREATE INDEX IF NOT EXISTS idx_authorized_access_emails_position ON authorized_access_emails(position);
CREATE INDEX IF NOT EXISTS idx_authorized_access_emails_property_employed ON authorized_access_emails(property_employed);

CREATE UNIQUE INDEX IF NOT EXISTS uq_dropdown_options_property_default
	ON dropdown_options (category)
	WHERE category = 'property' AND is_default;

CREATE INDEX IF NOT EXISTS idx_requests_request_id ON requests(request_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_requests_public_token ON requests(request_public_token);
CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_department ON requests(department);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_archived ON requests(archived);

CREATE INDEX IF NOT EXISTS idx_application_requests_request_id ON application_requests(request_id);
CREATE INDEX IF NOT EXISTS idx_application_requests_application ON application_requests(application);

CREATE INDEX IF NOT EXISTS idx_other_requests_request_id ON other_requests(request_id);
CREATE INDEX IF NOT EXISTS idx_other_requests_type ON other_requests(type);

CREATE INDEX IF NOT EXISTS idx_request_forwardings_request_id ON request_forwardings(request_id);
CREATE INDEX IF NOT EXISTS idx_request_forwardings_to_admin_id ON request_forwardings(to_admin_id);
CREATE INDEX IF NOT EXISTS idx_request_forwardings_to_property_employed ON request_forwardings(to_property_employed);
CREATE INDEX IF NOT EXISTS idx_request_forwardings_status ON request_forwardings(status);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
	NEW.updated_at = NOW();
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_requests_set_updated_at ON requests;

CREATE TRIGGER trg_requests_set_updated_at
BEFORE UPDATE ON requests
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

ALTER TABLE requests ADD COLUMN IF NOT EXISTS requester_email TEXT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS request_public_token TEXT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS property_employed TEXT;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS property_employed TEXT;

UPDATE requests
SET request_public_token = encode(gen_random_bytes(32), 'hex')
WHERE request_public_token IS NULL;

ALTER TABLE requests
	ALTER COLUMN request_public_token SET DEFAULT encode(gen_random_bytes(32), 'hex');

ALTER TABLE requests
	ALTER COLUMN request_public_token SET NOT NULL;

ALTER TABLE requests
	ADD COLUMN IF NOT EXISTS input_source TEXT NOT NULL DEFAULT 'form'
	CHECK (input_source IN ('form', 'manual'));

ALTER TABLE requests
	ADD COLUMN IF NOT EXISTS credentials_done BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE requests
	ADD COLUMN IF NOT EXISTS forwarding_status TEXT NOT NULL DEFAULT 'none'
	CHECK (forwarding_status IN ('none', 'forwarded', 'returned'));

ALTER TABLE requests
	ADD COLUMN IF NOT EXISTS original_mis_personnel BIGINT REFERENCES admins(id) ON DELETE SET NULL;

ALTER TABLE requests
	ADD COLUMN IF NOT EXISTS approved_by_email TEXT;

ALTER TABLE requests
	ADD COLUMN IF NOT EXISTS approved_by_name TEXT;

ALTER TABLE manager_emails
	ADD COLUMN IF NOT EXISTS position TEXT;

UPDATE manager_emails
SET position = COALESCE(NULLIF(TRIM(position), ''), department)
WHERE position IS NULL OR TRIM(position) = '';

ALTER TABLE manager_emails
	ALTER COLUMN position SET NOT NULL;

-- AUDIT LOGS TABLE
CREATE TABLE IF NOT EXISTS audit_logs (
	id BIGSERIAL PRIMARY KEY,
	admin_id BIGINT REFERENCES admins(id) ON DELETE SET NULL,
	action TEXT NOT NULL,
	entity_type TEXT NOT NULL,
	entity_id TEXT,
	old_values JSONB,
	new_values JSONB,
	ip_address INET,
	user_agent TEXT,
	details TEXT,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_id ON audit_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_type ON audit_logs(entity_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_id ON audit_logs(entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
