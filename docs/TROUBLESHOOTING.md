# Troubleshooting

| You see | Cause | Do |
|---|---|---|
| "The service is not available" | Server is off, or sleeping online | Wait a minute online. Locally run `start-backend.bat` |
| "The database is not reachable" | MongoDB is off, or Atlas refuses the address | Local: start the service "MongoDB". Atlas: Network Access must allow the server |
| The assistant finds nothing | No verified law fits | Admin website, Legal Knowledge Base: read and mark laws verified |
| Login says "not correct" | Wrong page, address or password | Administrators use `/admin/login`. Super Admin: [SUPER_ADMIN_GUIDE.md](SUPER_ADMIN_GUIDE.md) |
| "Locked" | Five wrong passwords | Wait 15 minutes |
| "Too many requests" | Limit reached | Wait 10 minutes |
| No code arrives | No email key is set | Set `BREVO_API_KEY` and `EMAIL_FROM` |
| File refused | Type, size over 4 MB, or a script inside | Save again as plain PDF |
| "The file is no longer stored" for every older file after moving the server | Other `DATA_KEY` | Set the first key again |
| 422 "The data did not pass validation" after an update | Database rules are old | `python -m scripts.init_db` |
| "Something went wrong" | Fault in the server | System page, look for the `X-Request-Id` |
| A script says "Refusing to ..." | The database is not on this computer | Correct: these scripts are only for local data |
| Port already in use | An older server still runs | Close its window |
| A page stays empty after a change of security headers | The browser blocked something | Press F12, Console, then compare with `vercel.json` |
