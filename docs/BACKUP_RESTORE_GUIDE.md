# Backup and restore

The free Atlas plan makes no backups. Make one every week and before each larger change.

Commands run in `backend`. They use the database named in `backend/.env`; the first line printed or the file name tells which one. On the project computer that is the **live** database.

## Make a backup and prove that it works

```powershell
.\.venv\Scripts\python -m scripts.verify_backup
```

It reads every record into `backend/backups/<date-time>/`, loads that into a throwaway database on this computer, compares each record, checks indexes and files, and removes the throwaway database. It writes nothing to the original. An older backup: add its folder, for example `backups/20261223-215615`.

Only a backup without the check: `python -m scripts.backup`.

## Keep it safe

A backup holds personal data. The folder is not on GitHub. Keep a copy on another disk, and keep `DATA_KEY` in a **different** safe place. Without the key, encrypted files in the backup cannot be opened; with both together, anyone can open them.

## Restore

Restoring goes only into an empty database. Collections with records are skipped, so nothing is overwritten.

1. Make a new empty database and put its address in `backend/.env`.
2. `python -m scripts.init_db`
3. `python -m scripts.backup --restore backups/<folder>`
4. Set the same `DATA_KEY` as before and start the server. Log in and open one document.

## Look at the database yourself

Open MongoDB Compass (local: `mongodb://127.0.0.1:27017`; live: the address from Atlas), choose the database and a collection. After an action on the website, press refresh and sort by `createdAt` descending. Only look; do not change records by hand.

```powershell
.\.venv\Scripts\python -m scripts.check_data
```

This finds duplicates, records without owner and invalid records. It changes nothing.
