# Super Admin account

The first Super Admin is put into the database by a script. Nobody can register as an administrator on the website.

## Create the account

The login comes from the environment, not from the code. In `backend/.env` (or the settings of the host):

```
SUPER_ADMIN_EMAIL=admin@yourdomain.com
SUPER_ADMIN_PASSWORD=
SUPER_ADMIN_NAME=Super Admin
```

Then run this in the `backend` folder, or double-click `seed-super-admin.bat` in the project folder:

```
.\.venv\Scripts\python -m scripts.seed_super_admin
```

- An empty email or password is asked for. The password is not shown while you type.
- The password is stored as a bcrypt hash (12 rounds), never as text.
- Run it as often as you like. An account that exists is not changed and not made twice, also when the server restarts.
- The server does the same at its first start when the database has no Super Admin and both values are set.
- The script writes to the database named in `MONGODB_URI` and `MONGODB_DB`, and prints its name first. Check that line.

After the first login, delete `SUPER_ADMIN_PASSWORD` from the settings.

## Log in

- Page: `/admin/login`. After login the dashboard opens.
- The normal login page refuses administrators, and the admin page refuses citizens and lawyers.
- Five wrong passwords lock the account for 15 minutes.
- Until the starting password is changed, a notice on every page asks for a new one.

## Change the password, email or two-factor login

Settings, Security tab:

- **Password:** needs the current password. All other devices are signed out.
- **Login email:** needs the current password. Use an address you can open, because reset codes go there.
- **Two-factor login:** a code from an authenticator app at every login, with ten recovery codes for a lost phone.

## Locked out

On the computer that has `backend/.env`:

```
.\.venv\Scripts\python -m scripts.set_admin_login --email admin@yourdomain.com
```

It asks for a new password and signs out every device. Add `--new-email` to change the address too.

## How the routes are protected

Every `/api/admin` route checks the login token and the role on the server. A Permissioned Admin gets only the modules a Super Admin ticked. Admin Management, the Admin Activity Log and Lawyer Approvals are for the Super Admin only. Hiding a menu item is only for convenience; the server decides.

## Tests

`backend/tests/test_super_admin.py` (8 tests): settings from the environment, bcrypt hash, no duplicates, bad input, login page, no admin registration, closed routes, change password.
