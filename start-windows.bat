@echo off
title AI Legal Platform
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download it from https://nodejs.org and run this file again. & pause & exit /b)
if not exist node_modules (echo Installing packages, first time only... & call npm install)
echo Starting on http://localhost:5173 ...
call npm run dev
pause
