$ErrorActionPreference = "Stop"

$projectDirectory = $PSScriptRoot
$dataDirectory = Join-Path (Split-Path -Parent $projectDirectory) "PhotoStyleStudioData"
$logDirectory = Join-Path $dataDirectory "logs"
$healthUrl = "http://127.0.0.1:4173/api/health"
$studioUrl = "http://127.0.0.1:4173/"
$env:PHOTO_STYLE_DATA_DIR = $dataDirectory

New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null

function Test-StudioReady {
  try {
    $health = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
    return $health.ok -eq $true -and $health.local -eq $true
  } catch {
    return $false
  }
}

if (-not (Test-StudioReady)) {
  $nodePath = (Get-Command node -ErrorAction Stop).Source
  $stdoutLog = Join-Path $logDirectory "server-output.log"
  $stderrLog = Join-Path $logDirectory "server-error.log"
  Start-Process -FilePath $nodePath -ArgumentList "server.js" -WorkingDirectory $projectDirectory -WindowStyle Hidden -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog

  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    Start-Sleep -Milliseconds 300
    if (Test-StudioReady) {
      $ready = $true
      break
    }
  }
  if (-not $ready) {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show("Photo Style Studio failed to start. Check $stderrLog", "Photo Style Studio") | Out-Null
    exit 1
  }
}

Start-Process $studioUrl
