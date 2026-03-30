INSERT INTO admins (name, email, username, password, role)
VALUES
	(
		'System Super Admin',
		'superadmin@thebellevue.com',
		'superadmin',
		crypt('superadmin123', gen_salt('bf', 10)),
		'superadmin'
	),
	(
		'MIS Admin',
		'admin@thebellevue.com',
		'admin',
		crypt('admin123', gen_salt('bf', 10)),
		'admin'
	)
ON CONFLICT (username) DO NOTHING;

INSERT INTO manager_emails (department, managername, email)
VALUES
	('Front Office', 'Front Office Manager', 'fo.manager@thebellevue.com'),
	('Housekeeping', 'Housekeeping Manager', 'hk.manager@thebellevue.com'),
	('Security', 'Security Manager', 'security.manager@thebellevue.com'),
	('Human Resources', 'HR Manager', 'hr.manager@thebellevue.com'),
	('Reservations', 'Reservations Manager', 'reservations.manager@thebellevue.com'),
	('Executive Office', 'Executive Office Manager', 'eo.manager@thebellevue.com'),
	('Engineering', 'Engineering Manager', 'engineering.manager@thebellevue.com'),
	('MIS', 'MIS Manager', 'mis.manager@thebellevue.com')
ON CONFLICT ON CONSTRAINT uq_manager_emails_department_email DO NOTHING;

WITH request_rows AS (
	INSERT INTO requests (
		request_id,
		associate_name,
		department,
		position,
		date_hired,
		manager,
		status,
		manager_comment,
		approval_date,
		mis_personnel,
		mis_remarks,
		completed_at,
		archived,
		created_at
	)
	VALUES
		(
			CONCAT(EXTRACT(YEAR FROM NOW())::INT, '-FO-001'),
			'Alex Santos',
			'Front Office',
			'Guest Service Agent',
			CURRENT_DATE - 90,
			'Front Office Manager',
			'pending',
			NULL,
			NULL,
			NULL,
			NULL,
			NULL,
			FALSE,
			NOW() - INTERVAL '3 days'
		),
		(
			CONCAT(EXTRACT(YEAR FROM NOW())::INT, '-MIS-001'),
			'Rina Cruz',
			'MIS',
			'IT Support Staff',
			CURRENT_DATE - 180,
			'MIS Manager',
			'completed',
			'Approved. Please prepare credentials.',
			NOW() - INTERVAL '8 days',
			(SELECT id FROM admins WHERE username = 'admin' LIMIT 1),
			'Credentials created and handed over to requester.',
			NOW() - INTERVAL '7 days',
			FALSE,
			NOW() - INTERVAL '10 days'
		),
		(
			CONCAT(EXTRACT(YEAR FROM NOW())::INT, '-HR-001'),
			'John Lim',
			'Human Resources',
			'HR Officer',
			CURRENT_DATE - 60,
			'HR Manager',
			'declined',
			'Declined due to incomplete business justification.',
			NOW() - INTERVAL '2 days',
			NULL,
			NULL,
			NULL,
			TRUE,
			NOW() - INTERVAL '4 days'
		)
	ON CONFLICT (request_id) DO NOTHING
	RETURNING id, request_id
)
INSERT INTO application_requests (request_id, application, permission, remarks)
SELECT id, 'OPERA', 'Bellevue Manila', 'Front desk profile access'
FROM request_rows
WHERE request_id LIKE '%-FO-001'
	AND NOT EXISTS (
		SELECT 1 FROM application_requests ar
		WHERE ar.request_id = request_rows.id AND ar.application = 'OPERA'
	)
UNION ALL
SELECT id, 'SUN SYSTEM', 'Bellevue Manila', 'User account and purchasing module access'
FROM request_rows
WHERE request_id LIKE '%-MIS-001'
	AND NOT EXISTS (
		SELECT 1 FROM application_requests ar
		WHERE ar.request_id = request_rows.id AND ar.application = 'SUN SYSTEM'
	)
UNION ALL
SELECT id, 'DELPHI', 'Bellevue Manila', 'Employee profile review access'
FROM request_rows
WHERE request_id LIKE '%-HR-001'
	AND NOT EXISTS (
		SELECT 1 FROM application_requests ar
		WHERE ar.request_id = request_rows.id AND ar.application = 'DELPHI'
	);

WITH request_rows AS (
	SELECT id, request_id
	FROM requests
	WHERE request_id IN (
		CONCAT(EXTRACT(YEAR FROM NOW())::INT, '-FO-001'),
		CONCAT(EXTRACT(YEAR FROM NOW())::INT, '-MIS-001')
	)
)
INSERT INTO other_requests (request_id, type, remarks)
SELECT id, 'Others', 'Department shared drive folder access'
FROM request_rows
WHERE request_id LIKE '%-FO-001'
	AND NOT EXISTS (
		SELECT 1 FROM other_requests o
		WHERE o.request_id = request_rows.id AND o.type = 'Others'
	)
UNION ALL
SELECT id, 'Email Address', 'Add to MIS mailing group'
FROM request_rows
WHERE request_id LIKE '%-MIS-001'
	AND NOT EXISTS (
		SELECT 1 FROM other_requests o
		WHERE o.request_id = request_rows.id AND o.type = 'Email Address'
	);

WITH completed_request AS (
	SELECT id
	FROM requests
	WHERE request_id = CONCAT(EXTRACT(YEAR FROM NOW())::INT, '-MIS-001')
	LIMIT 1
)
INSERT INTO application_credentials (request_id, application, username, password)
SELECT id, 'SUN SYSTEM', 'rina.cruz', 'TempPass@123'
FROM completed_request
WHERE NOT EXISTS (
	SELECT 1
	FROM application_credentials ac
	WHERE ac.request_id = completed_request.id
		AND ac.application = 'SUN SYSTEM'
		AND ac.username = 'rina.cruz'
);
