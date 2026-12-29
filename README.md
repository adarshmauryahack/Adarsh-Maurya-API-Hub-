# Adarsh Maurya API Hub

Node.js + Express + PostgreSQL developer portal with a responsive dashboard, account registration/sign-in, API marketplace, API-key management, usage logging, and a demo wallet-credit request ledger.

## Project files
- `server.js` — Express API and PostgreSQL integration
- `public/index.html` — application page
- `public/app.js` — frontend logic
- `public/style.css` — responsive styles
- `public/phonepe-qr.png` — supplied PhonePe QR image
- `.env.example` — local environment template
- `render.yaml` — Render Blueprint

## Run locally
1. Install Node.js 20+ and PostgreSQL.
2. Copy `.env.example` to `.env` and set your own database URL, a long random session secret, admin email, and strong admin password.
3. Run `npm install`.
4. Run `npm run check` to check JavaScript syntax.
5. Run `npm start`, then open `http://localhost:3000`.

Database tables are initialized on startup. The first admin account is created only when `ADMIN_EMAIL` and `ADMIN_PASSWORD` are configured and that email does not already exist. Never use example credentials in a public deployment.

## Deploy to Render
1. Push the contents of this folder to the GitHub repository root.
2. Create a Render Blueprint from that repository.
3. Set `DATABASE_URL` to the internal connection string of a PostgreSQL database you control.
4. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in Render's environment prompts. Render generates `SESSION_SECRET`.
5. Deploy and check `/api/health`.

This Blueprint intentionally does not create or replace a database. Configure `DATABASE_URL` yourself to avoid unexpectedly creating a duplicate database or changing an existing one.

## PhonePe / wallet notice
The supplied QR image is displayed in the wallet page. The wallet form only records a demo credit request and an optional screenshot for manual review. **This app does not verify UPI payments, initiate payments, or settle money.** A QR scan alone does not update the wallet. Never enter or share a UPI PIN, OTP, card number, or banking password in this website.

## Before public production launch
This starter project is not a fully audited payment or financial platform. Add CSRF protection, email verification, password reset, admin UI, audit logging, per-key usage limits, secure upload inspection and durable object storage, database backups, monitoring, privacy policy, terms, and a security review. Render's local filesystem is ephemeral unless persistent storage is configured.
