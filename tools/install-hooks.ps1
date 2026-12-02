// Installs the versioned pre-commit hook into .git/hooks.
# .git/hooks is not tracked by git and is never removed by switching branches,
# so main stays protected even when the working tree has no hook file.

$root = Split-Path $PSScriptRoot -Parent
$source = Join-Path $root '.githooks\pre-commit'
$target = Join-Path $root '.git\hooks\pre-commit'

if (-not (Test-Path $source)) {
  Write-Error "Missing $source"
  exit 1
}

New-Item -ItemType Directory -Force -Path (Split-Path $target -Parent) | Out-Null
Copy-Item $source $target -Force
Write-Host "Installed pre-commit hook -> $target"
Write-Host "Commits to 'main' will now be blocked."
