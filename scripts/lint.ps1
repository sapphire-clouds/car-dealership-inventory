<#
.SYNOPSIS
    Runs Ruff, Black and mypy on the backend and ESLint and Prettier on the frontend.
.PARAMETER Fix
    Apply Ruff fixes, Black and Prettier formatting instead of only checking.
.EXAMPLE
    .\scripts\lint.ps1
    .\scripts\lint.ps1 -Fix
#>
param([switch] $Fix)

. "$PSScriptRoot\_common.ps1"
Assert-Venv

if ($Fix) {
    Invoke-Step 'ruff --fix' $BackendDir { & $Python -m ruff check --fix . }
    Invoke-Step 'black' $BackendDir { & $Python -m black . }
    Invoke-Step 'prettier --write' $FrontendDir { npm run format }
}

Invoke-Step 'ruff' $BackendDir { & $Python -m ruff check . }
Invoke-Step 'black --check' $BackendDir { & $Python -m black --check . }
Invoke-Step 'mypy' $BackendDir { & $Python -m mypy }
Invoke-Step 'eslint + prettier' $FrontendDir { npm run lint }

Write-Host 'Lint clean.' -ForegroundColor Green
