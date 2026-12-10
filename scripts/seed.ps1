<#
.SYNOPSIS
    Loads sample data: 40 vehicles across 8 makes and six months of purchases and restocks.
.PARAMETER Reset
    Delete all existing data first. Without it, a database that already has vehicles is left alone.
.PARAMETER Docker
    Seed the running Docker stack (docker compose up) instead of the local dev database.
.EXAMPLE
    .\scripts\seed.ps1
    .\scripts\seed.ps1 -Docker -Reset
#>
param(
    [switch] $Reset,
    [switch] $Docker
)

. "$PSScriptRoot\_common.ps1"

$seedArgs = @()
if ($Reset) { $seedArgs += '--reset' }

if ($Docker) {
    Invoke-Step 'seed (docker)' $RepoRoot { docker compose exec api python -m app.seed @seedArgs }
}
else {
    Assert-Venv
    Invoke-Step 'seed' $BackendDir { & $Python -m app.seed @seedArgs }
}
