# Security Guide

This project now includes security controls for CSRF, review-link token lifetime, and HTML email escaping.

## 1) CSRF Protection (Cookie Auth)

### What problem this solves
Because auth uses cookies, browser requests can be forged from another site unless CSRF is enforced.

### Current implementation
1. Backend sets a readable `csrfToken` cookie on login (and can refresh via `/api/auth/csrf-token`).
2. Frontend axios interceptor reads the cookie and sends `X-CSRF-Token` on `POST/PUT/PATCH/DELETE`.
3. Backend verifies cookie token equals header token for state-changing requests when a session cookie exists.

Relevant files:

1. [backend/middleware/csrf.js](backend/middleware/csrf.js)
2. [backend/routes/auth.js](backend/routes/auth.js)
3. [frontend/src/api/csrf.ts](frontend/src/api/csrf.ts)
4. [frontend/src/main.tsx](frontend/src/main.tsx)

## 2) Review-Link JWT Lifetimes

### What changed
Manager and MIS review links are now short-lived by default:

1. `MANAGER_REVIEW_TOKEN_EXPIRES_IN=7d`
2. `MIS_REVIEW_TOKEN_EXPIRES_IN=7d`

Configured in [backend/.env](backend/.env).

## 3) HTML Escaping in Email Templates

### What problem this solves
User-controlled fields in HTML emails can inject unsafe markup into some mail clients.

### What changed
Dynamic fields are escaped before interpolation in email templates.

Relevant files:

1. [backend/routes/submitRequest.js](backend/routes/submitRequest.js)
2. [backend/routes/requests.js](backend/routes/requests.js)

## 4) Quick Setup Checklist

1. Restart backend so env changes are loaded.
2. Log in with the seeded `superadmin` account from [backend/db/init/002_seed.sql](backend/db/init/002_seed.sql).
3. Keep review token expiries at short values unless you have an operational reason to increase them.

## 5) Operational Notes

1. Do not share credentials in chat screenshots, logs, or frontend code.
