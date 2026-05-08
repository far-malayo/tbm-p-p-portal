# Quick Start Guide

## Start the System in 5 Minutes

### Step 1: Install Dependencies (One Time)
```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install

# Back to root
cd ..
```

### Step 2: Set Up Database

**Option A: Using Docker Compose (Recommended)**
```bash
# Create docker-compose.yml in root directory
# (Or use existing setup if available)
docker-compose up -d
```

**Option B: Using Local PostgreSQL**
```bash
# Create database
createdb tbm-portal

# Connect and create schema (optional - backend will auto-create)
psql tbm-portal

# Update backend/.env if needed:
DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/tbm-portal
```

### Step 3: Run Backend

**Terminal 1:**
```bash
cd backend
npm run dev
```

You should see:
```
Server running on port 5000
Database connected
```

### Step 4: Run Frontend

**Terminal 2:**
```bash
cd frontend
npm run dev
```

You should see:
```
VITE v8.0.1 ready in XXX ms
➜ Local:   http://localhost:5173/
```

### Step 5: Open in Browser

Navigate to: **http://localhost:5173**

You'll see the TBM login page with:
- Gold background
- Centered white card
- "B" logo
- "TBM POLICIES AND PROCEDURES" heading
- Username & Password fields
- "Forgot Password?" link
- "SIGN IN" button

## Create Your First Admin Account

### Option 1: Create via API
```bash
curl -X POST http://localhost:5000/api/admins \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Admin",
    "email": "john@example.com",
    "username": "johnadmin",
    "password": "TestPassword123!",
    "role": "superadmin",
    "property_employed": "The Bellevue Manila"
  }'
```

### Option 2: Create via Database
```sql
-- Connect to database
psql tbm-portal

-- Create admin table (if not exists)
CREATE TABLE IF NOT EXISTS admins (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT DEFAULT 'admin',
  property_employed TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert admin (password needs to be bcrypt hashed)
-- For testing, use bcrypt.hash("password", 10) in Node.js first
INSERT INTO admins (name, email, username, password, role, property_employed)
VALUES ('Test Admin', 'admin@test.com', 'admin', '$2b$10$...', 'superadmin', 'The Bellevue Manila');
```

### Option 3: Use Existing Script
Ask the development team for a database seed script.

## Test Login

1. Open browser to http://localhost:5173
2. Enter username and password
3. Click "SIGN IN"
4. If successful, you'll be redirected to `/repository` (currently shows welcome message)

## Troubleshooting

### "Cannot connect to database"
- Check PostgreSQL is running
- Verify DATABASE_URL in backend/.env
- Try: `psql postgres` to test connection

### "Port 5000 already in use"
- Change PORT in backend/.env
- Or kill process: `lsof -ti:5000 | xargs kill -9`

### "Port 5173 already in use"
- Change port in frontend/vite.config.ts
- Or kill process: `lsof -ti:5173 | xargs kill -9`

### API calls getting 404
- Check Vite proxy in vite.config.ts points to localhost:5000
- Check backend is running on port 5000
- Check URL paths in frontend/src/api/auth.ts

### CORS Errors
- Check backend allowedOrigins includes frontend URL
- Check backend index.js has cors() enabled
- Add frontend URL to FRONTEND_URL in .env

### Login shows "Invalid credentials"
- Verify admin user exists in database
- Check password is correct (case-sensitive)
- Check username isn't "admin" if that doesn't exist

## Useful Commands

```bash
# Terminal 1 - Backend
cd backend
npm run dev          # Start with auto-reload
npm run start        # Start without reload

# Terminal 2 - Frontend
cd frontend
npm run dev          # Start dev server
npm run build        # Build for production
npm run lint         # Check for errors

# Database
createdb tbm-portal          # Create database
psql tbm-portal              # Connect to database
\dt                          # List tables
SELECT * FROM admins;        # View admins
```

## Architecture Overview

```
User Browser (localhost:5173)
         ↓
     [React App]
         ↓
   [Vite Proxy] → /api/* → [Express Server] (localhost:5000)
                               ↓
                          [PostgreSQL]
```

- Frontend serves from **http://localhost:5173**
- Backend API on **http://localhost:5000/api**
- Database on **localhost:5432**

## Next Development Steps

1. ✅ Login page is complete
2. ⏳ Create admin dashboard
3. ⏳ Build repository page
4. ⏳ Add request management features
5. ⏳ Create public form submission
6. ⏳ Add email notifications
7. ⏳ Build audit log viewer

## Support

- Check `README.md` for detailed documentation
- Check `FIXES_SUMMARY.md` for what was fixed
- Check browser console (F12) for errors
- Check backend terminal for server logs

---

**System Ready!** Your TBM Policies and Procedures Portal is set up and ready for development.
