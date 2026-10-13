$ErrorActionPreference = "Stop"
$projectDirectory = $PSScriptRoot
$expectedDataDirectory = [System.IO.Path]::GetFullPath((Join-Path (Split-Path -Parent $projectDirectory) "PhotoStyleStudioData"))
$listener = Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
  $health = Invoke-RestMethod -Uri "http://127.0.0.1:4173/api/health" -TimeoutSec 3
  $studioProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)"
  if (-not $health.local -or -not $health.ok -or
      [System.IO.Path]::GetFullPath($health.dataDirectory) -ne $expectedDataDirectory -or
      $studioProcess.Name -ne "node.exe" -or $studioProcess.CommandLine -notmatch 'server\.js(?:\s|$|"|\x27)') {
    throw "Port 4173 does not belong to this Photo Style Studio. Close the conflicting app manually."
  }
  Stop-Process -Id $studioProcess.ProcessId -ErrorAction Stop
  for ($attempt = 0; $attempt -lt 20; $attempt++) {
    if (-not (Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue)) { break }
    Start-Sleep -Milliseconds 200
  }
}
& (Join-Path $projectDirectory "start-local.ps1")
