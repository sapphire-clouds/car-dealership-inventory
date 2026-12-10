# Shared helpers for the scripts in this folder. Dot-source it: . "$PSScriptRoot\_common.ps1"

$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RepoRoot 'backend'
$FrontendDir = Join-Path $RepoRoot 'frontend'
$Python = Join-Path $RepoRoot '.venv\Scripts\python.exe'

function Assert-Venv {
    if (-not (Test-Path $Python)) {
        throw "No virtual environment found at .venv. Create it with:`n" +
        "  python -m venv .venv`n" +
        "  .venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt"
    }
}

# Runs a native command in a folder and stops the script if it fails.
function Invoke-Step {
    param(
        [Parameter(Mandatory)] [string] $Name,
        [Parameter(Mandatory)] [string] $Directory,
        [Parameter(Mandatory)] [scriptblock] $Command
    )
    Write-Host "==> $Name" -ForegroundColor Cyan
    Push-Location $Directory
    try {
        & $Command
        if ($LASTEXITCODE -ne 0) { throw "$Name failed (exit code $LASTEXITCODE)" }
    }
    finally {
        Pop-Location
    }
}
