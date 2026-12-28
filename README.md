# Adarsh Maurya API Hub

A Node.js + Express + PostgreSQL developer portal inspired by the supplied dashboard screenshots.

## Included
- Responsive white/blue developer dashboard
- Email/password registration and sign-in
- API marketplace and API key generation/revocation
- Hashed API keys (the raw key is shown only once)
- Demo text API with Bearer authentication and usage logging
- Wallet demo-credit request ledger with admin review
- PostgreSQL schema initialization on startup
- Render Blueprint (`render.yaml`)

## Important wallet note
The wallet displays the supplied PhonePe QR image (`public/phonepe-qr.png`) and accepts a payment confirmation screenshot for manual review. The app does **not** automatically verify UPI payments or process/settle money. Admin approval is required before a demo wallet credit is added. Before enabling real-money payments, obtain appropriate adult/business oversight and implement a compliant payment provider, clear terms, refunds, audit logs, and security review. Do not collect UPI PINs, OTPs, card data, or banking passwords.

## Run locally
1. Install Node.js 20+ and PostgreSQL.
2. Copy `.env.example` to `.env`.
3. Set `DATABASE_URL`, a long random `SESSION_SECRET`, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD`.
4. Run `npm install`.
5. Run `npm start`.
6. Open `http://localhost:3000`.

The first admin account is created on startup only if `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set and the account does not already exist. Never deploy with the example password.

## Deploy to Render
1. Push this project to a GitHub repository.
2. In Render, create a Blueprint from that repository.
3. Review the proposed web service and PostgreSQL database.
4. Set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` in the Blueprint's environment prompts.
5. Apply the Blueprint and wait for the health check at `/api/health`.

## Production hardening before public launch
- Add email verification and password reset.
- Add CSRF protection and stricter origin policy.
- Add admin UI, audit log, API rate limits per key, and usage-based billing only after a proper billing design.
- Use object storage for uploaded reference images; local Render filesystem is ephemeral.
- Configure backups, monitoring, privacy policy, terms, and support contact.
- Review file upload handling and malware scanning.
