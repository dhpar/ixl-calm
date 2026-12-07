# Launches Chrome with a dedicated "IXL Calm" profile, so the extension and this
# setup never touch your normal browsing profile.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File tools/open-profile.ps1

param(
  [string]$ProfileDir = (Join-Path $env:LOCALAPPDATA 'IXLCalmProfile')
)

$candidates = @(
  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
  (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
  (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
) | Where-Object { Test-Path $_ }

if (-not $candidates) {
  Write-Error 'Chrome not found. Install Chrome or edit $candidates in this script.'
  exit 1
}

$chrome = $candidates[0]
New-Item -ItemType Directory -Force -Path $ProfileDir | Out-Null

$extensionDir = Join-Path $PSScriptRoot '..\extension' | Resolve-Path

Write-Host "Chrome:   $chrome"
Write-Host "Profile:  $ProfileDir"
Write-Host "Extension: $extensionDir"
Write-Host ''
Write-Host 'First run in this profile:'
Write-Host '  1. Turn on Developer mode on the extensions page.'
Write-Host '  2. Load unpacked -> select the extension folder above.'
Write-Host ''

Start-Process -FilePath $chrome -ArgumentList @(
  "--user-data-dir=$ProfileDir",
  '--profile-directory=Default',
  'https://www.ixl.com/',
  'chrome://extensions/'
)
