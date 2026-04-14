# TBM Access Authorization

This project uses Docker Compose to run:
- PostgreSQL database
- Node.js backend API
- React frontend (served by Nginx)

## Default System Login
Use the seeded super admin account to access the system:

- Username: `superadmin`
- Password: `superadmin123`

## After Cloning the Repository

### 1. Prerequisites
Make sure you have the following installed:
- Docker Desktop (or Docker Engine)
- Docker Compose

### 2. Start the System
From the project root, run:

```bash
docker-compose up --build
```

If you want to run it in the background:

```bash
docker-compose up --build -d
```

### 3. Open the App
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000

### 4. Sign In
Use:
- Username: `superadmin`
- Password: `superadmin123`

## Useful Commands

### Stop all services
```bash
docker-compose down
```

### Reset everything (including database volume)
Use this when you need a clean database and to re-run seed scripts.

```bash
docker-compose down -v
docker-compose up --build
```

## Notes
- The initial super admin account is seeded from `backend/db/init/002_seed.sql`.
- Backend environment variables are loaded from `backend/.env`.
- Set `FRONTEND_URL` in `backend/.env` to the browser origin of the frontend so CORS and email links stay aligned.
- Set `PUBLIC_COMPLETED_DETAILS_RETENTION_DAYS` in `backend/.env` to control how long completed public details links stay valid (default: `7` days).
- If `backend/.env` is missing in your copy, create it before starting containers.
