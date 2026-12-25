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
    $key = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($key)
    $dataKey = [Convert]::ToBase64String($key)
    (Get-Content .env.example) -replace '^JWT_SECRET=$', "JWT_SECRET=$secret" -replace '^DATA_KEY=$', "DATA_KEY=$dataKey" | Set-Content .env -Encoding ascii
    Write-Host 'Created backend\.env with a new random JWT_SECRET and DATA_KEY'
} else { Write-Host 'backend\.env already exists, left unchanged' }

.\.venv\Scripts\python -m scripts.init_db
Write-Host 'Optional demo data (development only):  .\.venv\Scripts\python -m scripts.seed_dev'
