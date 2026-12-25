# Security audit

Date: 25 December 2026. Method: reading the code, dependency scan, search of the Git history for secrets, automated tests. This was not a penetration test by an outside expert.

| Risk (OWASP Top 10, 2021) | What protects the project | Test |
|---|---|---|
| A01 Broken access control | Role, permission and owner checked on the server for each address | `test_api`, `test_security2`, API collection |
| A02 Cryptographic failures | bcrypt, tokens stored only as keyed hashes, files and analyses encrypted with AES-256-GCM, HTTPS | `test_security2`, `test_operations` |
| A03 Injection | Typed input, no text is run as a query, strict database rules, no HTML from users is run | API collection (database operator as email) |
| A04 Insecure design | Consent before sharing, unverified law never shown | `test_kb_versions`, browser test `library` |
| A05 Misconfiguration | Security headers, API pages switched off online, scripts that fill or empty a database refuse one that is not local | browser tests run with the headers, `test_operations` |
| A06 Vulnerable components | Starlette updated (7 published weaknesses before), npm scan 0 | `npm audit`, runs on GitHub |
| A07 Authentication failures | Lock after 5 attempts, limits, two-factor login, token rotation | `test_security2`, browser test `super_admin` |
| A08 Integrity failures | Law texts keep earlier versions; encrypted data that was changed is not opened | `test_kb_versions` |
| A09 Logging | Audit log, request number and time, record of server errors without personal data, 30 days | `test_complaints` |
| A10 Server-side requests | The server opens no address given by a user | code reading |

## Files

The type is decided from the content, not the name. PDFs with scripts or attachments, Word files with macros and disguised programs are refused. This is a rule check. No virus scanner is connected.

## Website headers

Content-Security-Policy (only own scripts and Google login), X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, Strict-Transport-Security. `npm run preview` sends them too (except the last), so the browser tests notice a page they would break. Styles inside elements stay allowed, because the charts and animations need them. The Google button could not be tested with the policy, because no client ID is set.

## Open points

| Point | Who |
|---|---|
| The Super Admin password was written in a chat. Choose a new one and turn on two-factor login | Owner |
| The first Atlas database user's password should be changed | Owner |
| Atlas accepts connections from every address, because Vercel's free plan has no fixed one. Password and TLS protect it | Accepted for the free plan |
| `DATA_KEY` must be kept in a safe second place. Without it, stored files cannot be opened | Owner |
| Files stored before 25 December 2026 are not encrypted until `scripts.encrypt_files --yes` is run | Owner decides |
