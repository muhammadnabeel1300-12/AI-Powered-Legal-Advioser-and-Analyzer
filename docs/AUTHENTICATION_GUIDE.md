# Login, roles and permissions

## Login

| Step | How it works |
|---|---|
| Password | At least 8 characters with upper and lower case, number and symbol, at most 72 bytes. Stored as a bcrypt hash (12 rounds) |
| Access token | JWT, 15 minutes, kept only in the memory of the page |
| Refresh token | Random, in an httpOnly cookie. 7 days with "Remember me", otherwise 1 day. Every use gives a new one. A stolen, already used one ends the whole login |
| Wrong password | Five times: locked for 15 minutes. The answer is the same for an unknown address |
| Many attempts | Limits per address, counted in the database |
| Two-factor login | Code from an authenticator app, ten recovery codes, each works once. Turn it on in Settings, Security |
| Forgot password | A 6-digit code by email, 15 minutes, five attempts. Online this needs the email key (`BREVO_API_KEY`) |

Changing the password, "log out everywhere" and suspending an account end all logins at once.

## Who gets in

- Citizens can use the site at once. Lawyers wait until an administrator approves them.
- Administrators cannot register. They use `/admin/login`, and the two login pages refuse each other's accounts.
- First Super Admin and a lost login: [SUPER_ADMIN_GUIDE.md](SUPER_ADMIN_GUIDE.md).

## Rights

The server checks every request; hiding a button is only for convenience.

- Citizen: own records only. A record of somebody else answers 404, so nobody learns that it exists.
- Lawyer: acts for clients only while approved, and sees only accepted chats and files shared there. Consent can be taken back.
- Permissioned Admin: only the ticked modules. Super Admin rights can never be given away through the ticks.
- Super Admin: everything, including the administrators and their activity.

The right needed for each address is in [API_DOCUMENTATION.md](API_DOCUMENTATION.md), column "Who".
