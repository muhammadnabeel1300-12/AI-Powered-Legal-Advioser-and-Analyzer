# One-time setup for the API: virtual environment, packages, .env with a random secret, collections and indexes.
# Safe to run again: it never overwrites an existing .env and never deletes data.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Test-Path .venv)) { python -m venv .venv }
.\.venv\Scripts\python -m pip install --disable-pip-version-check -q -r requirements.txt

if (-not (Test-Path .env)) {
    $bytes = New-Object byte[] 48
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $secret = [Convert]::ToBase64String($bytes) -replace '[+/=]', ''
    (Get-Content .env.example) -replace '^JWT_SECRET=$', "JWT_SECRET=$secret" | Set-Content .env -Encoding ascii
    Write-Host 'Created backend\.env with a new random JWT_SECRET'
} else { Write-Host 'backend\.env already exists, left unchanged' }

.\.venv\Scripts\python -m scripts.init_db
Write-Host 'Optional demo data (development only):  .\.venv\Scripts\python -m scripts.seed_dev'
