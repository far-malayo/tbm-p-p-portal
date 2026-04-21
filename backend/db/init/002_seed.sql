INSERT INTO admins (name, email, username, password, role, property_employed)
VALUES
	(
		'System Super Admin',
		'tbm-mis@thebellevue.com',
		'superadmin',
		crypt('superadmin123', gen_salt('bf', 10)),
		'superadmin',
		'Bellevue Manila'
	);

