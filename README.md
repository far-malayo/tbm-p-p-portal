# TBM Policies and Procedures Portal

A full-stack admin portal for managing policies and procedures with login, repository management, and audit logging.

## Project Structure

```
tbm-portal/
├── backend/          # Express.js API server
│   ├── middleware/   # Authentication and utility middleware
│   ├── routes/       # API route handlers
│   ├── services/     # Business logic services
│   ├── db.js         # PostgreSQL database connection
│   └── index.js      # Express app setup
├── frontend/         # React + TypeScript application
│   ├── src/
│   │   ├── pages/    # Page components
│   │   ├── components/  # Reusable components
│   │   ├── routes/   # Route protection logic
│   │   ├── api/      # API client calls
│   │   ├── contexts/ # React contexts
│   │   └── design/   # CSS stylesheets
│   └── vite.config.ts # Vite build configuration
└── package.json      # Root package.json
```

## Setup Instructions

### Prerequisites
- Node.js 18+ 
- PostgreSQL 12+
- npm or yarn

### 1. Install Dependencies

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install

# Return to root
cd ..
```

### 2. Environment Setup

#### Backend (.env file created)
The backend already has a `.env` file configured. For local development, update if needed:

```
DATABASE_URL=postgres://postgres:farrah@localhost:5432/tbm-portal
JWT_SECRET=your-secret-key
FRONTEND_URL=http://localhost:5173
PORT=5000
```

#### Create Database
```bash
# Using PostgreSQL
createdb tbm-portal

# Or connect to PostgreSQL and run:
CREATE DATABASE tbm-portal;
```

### 3. Run the Application

#### Terminal 1: Start Backend (from /backend)
```bash
npm run dev
```
Backend runs on http://localhost:5000

#### Terminal 2: Start Frontend (from /frontend)
```bash
npm run dev
```
Frontend runs on http://localhost:5173

### 4. Access the Application

Open your browser and navigate to:
```
http://localhost:5173
```

You'll be redirected to the login page at `/misadmin`

## Login Credentials

Create an admin account by running the backend setup script, or use default credentials if configured.

## Features

- ✅ **Admin Login** - Clean, modern login interface
- ✅ **Protected Routes** - Authentication-based route protection
- ✅ **Audit Logging** - Track all admin actions
- ✅ **Toast Notifications** - User feedback for all actions
- ✅ **Responsive Design** - Works on desktop and mobile
- ✅ **Token-based Auth** - JWT authentication with secure cookies

## API Endpoints

### Auth Routes
- `POST /api/auth/login` - Admin login
- `POST /api/auth/logout` - Admin logout
- `GET /api/auth/me` - Get current user (protected)

### Admin Management
- `POST /api/admins` - Create new admin
- `GET /api/admins` - Get all admins (superadmin only)
- `PUT /api/admins/:id` - Update admin
- `DELETE /api/admins/:id` - Delete admin

### Other Routes
- `GET /api/requests/requests/filter-options` - Get filter options (protected)
- `GET /api/audit-logs` - Get audit logs (protected)
- `GET /api/dropdowns` - Get dropdown data
- `GET /api/managers` - Get manager list

## Styling

The application uses:
- **Fonts**: Cinzel (headings), Josefin Sans (body)
- **Colors**: Gold (#b8963e), Dark Brown (#967327)
- **Design**: Elegant, luxury hotel aesthetic

## Development Notes

- Frontend uses Vite for fast development builds
- Backend uses nodemon for auto-restart on file changes
- React Router v7 for client-side routing
- Axios for API calls with cookie support
- React Toastify for notifications

## Troubleshooting

### Database Connection Error
Ensure PostgreSQL is running and DATABASE_URL is correct

### CORS Issues
Check that FRONTEND_URL in backend .env matches your frontend URL

### Port Already in Use
Change PORT in backend .env or frontend vite.config.ts

## Next Steps

1. Set up your PostgreSQL database
2. Create admin user account (via signup or script)
3. Log in with credentials
4. Build out remaining pages (Repository, Manual Input, etc.)
5. Implement full CRUD operations for each module

## Support

For issues or questions about the setup, check the backend console logs and browser DevTools.
