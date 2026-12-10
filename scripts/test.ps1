<#
.SYNOPSIS
    Runs the backend (pytest) and frontend (Vitest) test suites with coverage.
.PARAMETER Backend
    Only run the backend tests.
.PARAMETER Frontend
    Only run the frontend tests.
.PARAMETER E2E
    Also run the Playwright smoke test against the running Docker stack
    (start it first with: docker compose up --build -d --wait).
.EXAMPLE
    .\scripts\test.ps1
    .\scripts\test.ps1 -Backend
#>
param(
    [switch] $Backend,
    [switch] $Frontend,
    [switch] $E2E
)

. "$PSScriptRoot\_common.ps1"

$runAll = -not ($Backend -or $Frontend)

if ($runAll -or $Backend) {
    Assert-Venv
    Invoke-Step 'pytest' $BackendDir { & $Python -m pytest --cov --cov-fail-under=90 }
}
if ($runAll -or $Frontend) {
    Invoke-Step 'vitest' $FrontendDir { npm run coverage }
}
if ($E2E) {
    Invoke-Step 'playwright' $FrontendDir { npm run e2e }
}

Write-Host 'All tests passed.' -ForegroundColor Green
