@echo off
title Test environment (database insaaf_test on this computer)
cd /d "%~dp0backend"
if not exist .venv (echo First run: powershell -ExecutionPolicy Bypass -File backend\setup.ps1 & pause & exit /b)
if not exist ..\TEST_ACCOUNTS_AND_ACCESS.md .venv\Scripts\python -m scripts.test_env setup || (pause & exit /b)
start "Test server (8001)" .venv\Scripts\python -m scripts.test_env serve
cd /d "%~dp0"
set VITE_API_TARGET=http://127.0.0.1:8001
call npx vite --port 5175 --strictPort --open
