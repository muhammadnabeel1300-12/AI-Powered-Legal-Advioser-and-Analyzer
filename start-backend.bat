@echo off
title AI Legal Advisor API (FastAPI + MongoDB)
cd /d "%~dp0backend"
sc query MongoDB | find "RUNNING" >nul || (echo MongoDB service is not running. Start it with:  net start MongoDB   (as administrator) & pause & exit /b)
if not exist .venv (echo First run: setting up the backend... & powershell -ExecutionPolicy Bypass -File setup.ps1)
echo API on http://127.0.0.1:8000  (docs: http://127.0.0.1:8000/api/docs)
.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
pause
