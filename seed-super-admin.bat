@echo off
rem Makes the Super Admin in the database that backend\.env points to. Safe to run again: an existing account is never changed.
cd /d "%~dp0backend"
echo.
echo  Create the Super Admin. Nothing appears while you type the password: that is normal.
echo  The password needs 8 or more characters with a capital letter, a small letter, a number and a symbol.
echo.
".venv\Scripts\python.exe" -m scripts.seed_super_admin
echo.
pause
