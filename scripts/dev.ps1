<#
.SYNOPSIS
    Starts the API with reload on http://localhost:8000 and the Vite dev server on
    http://localhost:5173 (which proxies /api to the API). Ctrl+C stops both.
.PARAMETER Install
    Install backend and frontend dependencies first.
.EXAMPLE
    .\scripts\dev.ps1
    .\scripts\dev.ps1 -Install
#>
param([switch] $Install)

. "$PSScriptRoot\_common.ps1"

if ($Install) {
    if (-not (Test-Path $Python)) {
        Invoke-Step 'create .venv' $RepoRoot { python -m venv .venv }
    }
    Invoke-Step 'pip install' $RepoRoot { & $Python -m pip install -r backend\requirements-dev.txt }
    Invoke-Step 'npm ci' $FrontendDir { npm ci }
}
Assert-Venv

Write-Host '==> API on http://localhost:8000 (docs at /docs)' -ForegroundColor Cyan
$api = Start-Process -FilePath $Python -WorkingDirectory $BackendDir -NoNewWindow -PassThru `
    -ArgumentList '-m', 'uvicorn', 'app.main:app', '--reload', '--port', '8000'

try {
    Write-Host '==> Frontend on http://localhost:5173' -ForegroundColor Cyan
    Push-Location $FrontendDir
    npm run dev
}
finally {
    Pop-Location
    if (-not $api.HasExited) {
        # /T also stops the reloader's worker process.
        taskkill /PID $api.Id /T /F | Out-Null
    }
}
