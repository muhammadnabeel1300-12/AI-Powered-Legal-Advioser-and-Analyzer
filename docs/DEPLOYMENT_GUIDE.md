# Deployment

## Four separate environments

| Environment | Database | Settings | Start |
|---|---|---|---|
| Development | local, your own | `backend/.env` from `.env.example` | `start-backend.bat`, `npm run dev` |
| Test | local `insaaf_test`, own keys | made by the script | `start-test-env.bat` |
| Staging | own Atlas project, `insaaf_staging` | `backend/env/staging.env.example` | prepared, **not created**: it needs a second free Atlas project from the owner |
| Production | Atlas `insaaf` | Vercel, Environment Variables | push to `main` |

Every environment has its own `JWT_SECRET` and `DATA_KEY`. Seeding, QA and clearing scripts refuse a database that is not local.

## Publish

1. All tests pass ([AUTOMATION_TESTING_GUIDE.md](AUTOMATION_TESTING_GUIDE.md)).
2. Backup: `python -m scripts.verify_backup`.
3. When collections or indexes changed: `python -m scripts.init_db` with the live address. Online the server does not do this itself.
4. When laws were added: `python -m scripts.load_laws`. New laws wait for review. Existing texts stay as they are.
5. Push `main`. Vercel builds the website and the server.
6. Administrator website: `python tools/sync_admin_panel.py`, then in `admin-panel` build, commit and `vercel deploy --prod`.
7. Check `/api/health`, the login page and one question.

**Go back:** in Vercel, Deployments, choose the last good one, **Promote to Production**. The database rules only ever add fields, so the earlier version still works with them.

## Settings in production

`MONGODB_URI`, `MONGODB_DB`, `JWT_SECRET`, `DATA_KEY`, `APP_ENV=production`, `STORAGE_PROVIDER=gridfs`, `COOKIE_SECURE=true`. Optional and free: `BREVO_API_KEY` with `EMAIL_FROM` (emails), `LLM_API_KEY` (simple words), `GOOGLE_CLIENT_ID` (Google login). List with explanations: `backend/.env.example`.

Never change `DATA_KEY` once files are stored.
