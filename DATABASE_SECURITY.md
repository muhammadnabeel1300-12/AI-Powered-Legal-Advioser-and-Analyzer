# Database and API Security

What protects the data today, and what still has to be done before real users.

## Passwords and accounts
- Passwords are hashed with **bcrypt (cost 12)**. The `users` validator accepts only bcrypt hashes and rejects any `password` field, so a plain password cannot be stored even by mistake.
- Password rule: 8–128 characters, upper and lower case, a number and a symbol (checked by the API).
- **Login protection:** 5 wrong passwords lock the account for 15 minutes (stored in the user document, so it survives a restart), plus a per-IP limit of 20 login attempts a minute. Unknown e-mails take the same time as real ones and get the same message, so attackers cannot find which accounts exist.
- **Account verification:** lawyers must enter a 6-digit code before they can sign in; citizens can verify later. Codes are random, stored only as HMAC-SHA256 hashes, expire after 15 minutes and allow 5 tries.
- **Password reset:** same code mechanism; "forgot password" answers the same way whether or not the account exists. A reset or password change signs the user out on every device.
- E-mail/SMS sending is planned. Until then codes are written to `backend/outbox` and, in development only, shown on screen (`DEV_EXPOSE_CODES`). The API refuses to start with that switch on in production.

## Sessions (JWT)
- **Access token:** JWT (HS256), 15 minutes, holds user id, role and a `tokenVersion`. It is kept only in memory in the browser, never in localStorage.
- **Refresh token:** random 48-byte value in an **httpOnly, SameSite=Strict** cookie limited to `/api/auth` (Secure flag when `COOKIE_SECURE=true`). Only its hash is stored (`auth_tokens`).
- **Rotation with reuse detection:** every refresh issues a new token; if an old one is used again, the whole session family is revoked.
- **Instant revocation:** suspending a user, turning off an admin, changing or resetting a password bumps `tokenVersion`, which invalidates all access tokens at once.
- Expired tokens and codes are deleted automatically by a TTL index.

## Role-based access control
- Roles: citizen, lawyer, admin (Permissioned) and super_admin, stored in `roles`; permission codes in `permissions`.
- Every route checks the role (`require_role`) or the exact permission (`require_permission("lawyers.verify")`). The React app hides buttons too, but the **server is the gate**: the integration test checks that a Permissioned Admin gets 403 from the API, not just a hidden page.
- **Super Admin rights cannot be given away:** `admins.view`, `admins.manage` and `payments.refund` are not grantable; the API rejects them when creating or editing an admin and also strips them when calculating permissions. A Super Admin cannot be created through the web at all (only by the server operator).
- Lawyers must be **approved** before they can accept requests or appear in Find a Lawyer.

## Data isolation
- Every query for private data is filtered by the signed-in user (owner, participant or assigned lawyer). Someone else's record returns **404**, so ids cannot be probed.
- A lawyer can download a shared document only while the chat is accepted and consent is not revoked. Admins can open verification files only with `lawyers.verify`.
- AI conversations, documents, payments and notifications are per account.

## Files
- Type is checked by the file's first bytes (PDF/JPEG/PNG), not by its name; 4 MB limit.
- Files are saved under random names in `backend/uploads`; paths are resolved and checked so nothing outside that folder can be served. MongoDB stores only metadata and a SHA-256 hash.
- Downloads send `Cache-Control: no-store`.

## Input validation (two layers)
1. Pydantic models on every request (types, lengths, enums, Pakistani phone format, password rule).
2. `$jsonSchema` validators on every collection with `validationAction: error`.
Error messages are short sentences and never echo the submitted values.

## Data minimisation
- No CNIC stored (rejected by the validator).
- No card number, CVV, PIN or OTP can be stored (rejected by the payments validator). Card and wallet details are meant to be entered on the gateway's own page.
- Extracted document text is not stored; analyses keep only the sections, reasons and scores.
- Payment amounts come from the server (lawyer's fee), never from the browser. No API route marks a payment as paid; that will only happen from a verified gateway webhook.

## Audit
- `audit_logs` records registrations, sign-ins and failed sign-ins, password changes, case status changes, uploads, shares and deletions, consent changes, appointments, payments and every admin action, with actor, role, target, IP and time.
- There is no API to change or delete audit entries. For stronger protection in production, give the application database user `insert`/`find` only on `audit_logs` through a custom MongoDB role.

## Secrets and configuration
- Secrets live only in `backend/.env` (git-ignored). `setup.ps1` generates a random `JWT_SECRET`; the API refuses to start without a 32+ character secret.
- The React bundle contains no secret: it calls `/api` on its own origin.
- CORS allows only the configured origins; responses carry `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store` for API data. Interactive API docs are switched off in production.

## MongoDB server
- Listens on `127.0.0.1` only (checked in `mongod.cfg`).
- **Authentication is not enabled yet** on this development install. Before any real data: enable `security.authorization`, create a least-privilege user with `readWrite` on `pakistan_legal_advisor`, and put it in `MONGODB_URI` (steps in `MONGODB_SETUP.md`, section 9).
- Back up daily and test restores.

## Known limits (honest list)
- Per-IP rate limits are counted in MongoDB (`rate_limits`), so all server copies share them. The address is stored only as a keyed hash and the record deletes itself.
- E-mail/SMS delivery, a payment gateway and the RAG answer service are not connected yet.
- Administrators sign in at `/admin/login`. There is no public sign-up for them.
