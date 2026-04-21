# Security Guide

This project includes security controls for review-link token lifetime and HTML email escaping.

## 1) Review-Link JWT Lifetimes

### What changed
Manager and MIS review links are now short-lived by default:

1. `MANAGER_REVIEW_TOKEN_EXPIRES_IN=7d`
2. `MIS_REVIEW_TOKEN_EXPIRES_IN=7d`

Configured in [backend/.env](backend/.env).

## 2) HTML Escaping in Email Templates

### What problem this solves
User-controlled fields in HTML emails can inject unsafe markup into some mail clients.

### What changed
Dynamic fields are escaped before interpolation in email templates.

Relevant files:

1. [backend/routes/submitRequest.js](backend/routes/submitRequest.js)
2. [backend/routes/requests.js](backend/routes/requests.js)

## 3) Quick Setup Checklist

1. Restart backend so env changes are loaded.
2. Log in with the seeded `superadmin` account from [backend/db/init/002_seed.sql](backend/db/init/002_seed.sql).
3. Keep review token expiries at short values unless you have an operational reason to increase them.

## 4) Operational Notes

1. Do not share credentials in chat screenshots, logs, or frontend code.
