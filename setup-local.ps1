$ErrorActionPreference = "Stop"

$projectDirectory = $PSScriptRoot
$dataDirectory = Join-Path (Split-Path -Parent $projectDirectory) "PhotoStyleStudioData"
$resourceDirectory = Join-Path $projectDirectory "resources"
$pythonEnvironment = Join-Path $projectDirectory ".venv"

foreach ($name in @("uploads", "outputs", "projects", "plans", "cache", "models", "config", "logs", "skills", "skill-previews")) {
  New-Item -ItemType Directory -Force -Path (Join-Path $dataDirectory $name) | Out-Null
}

$skillSource = Join-Path $resourceDirectory "skills"
if (Test-Path -LiteralPath $skillSource) {
  Get-ChildItem -LiteralPath $skillSource -Directory | ForEach-Object {
    $sourceDirectory = $_.FullName
    $targetDirectory = Join-Path (Join-Path $dataDirectory "skills") $_.Name
    Get-ChildItem -LiteralPath $sourceDirectory -File -Recurse | ForEach-Object {
      $relativeFile = $_.FullName.Substring($sourceDirectory.Length + 1)
      $targetFile = Join-Path $targetDirectory $relativeFile
      if (-not (Test-Path -LiteralPath $targetFile)) {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $targetFile) | Out-Null
        Copy-Item -LiteralPath $_.FullName -Destination $targetFile
      }
    }
    New-Item -ItemType Directory -Force -Path (Join-Path (Join-Path $dataDirectory "skill-previews") $_.Name) | Out-Null
  }
}

$previewReadme = Join-Path $resourceDirectory "skill-previews\README.md"
if (Test-Path -LiteralPath $previewReadme) {
  $targetPreviewReadme = Join-Path $dataDirectory "skill-previews\README.md"
  if (-not (Test-Path -LiteralPath $targetPreviewReadme)) { Copy-Item -LiteralPath $previewReadme -Destination $targetPreviewReadme }
}

$configExample = Join-Path $resourceDirectory "relay.env.example"
$targetConfigExample = Join-Path $dataDirectory "config\relay.env.example"
if ((Test-Path -LiteralPath $configExample) -and -not (Test-Path -LiteralPath $targetConfigExample)) {
  Copy-Item -LiteralPath $configExample -Destination $targetConfigExample
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js was not found. Install Node.js 18 or newer first."
}

if (-not (Test-Path -LiteralPath (Join-Path $pythonEnvironment "Scripts\python.exe"))) {
  $python = Get-Command python -ErrorAction SilentlyContinue
  if (-not $python) { throw "Python was not found. Install Python 3.11 or 3.12 first." }
  & $python.Source -m venv $pythonEnvironment
  & (Join-Path $pythonEnvironment "Scripts\python.exe") -m pip install --upgrade pip
  & (Join-Path $pythonEnvironment "Scripts\python.exe") -m pip install -r (Join-Path $projectDirectory "requirements.txt")
}

Write-Host "Photo Style Studio is ready." -ForegroundColor Green
Write-Host "Project: $projectDirectory"
Write-Host "Data: $dataDirectory"
Write-Host "Next: run start-local.cmd and configure the API at the bottom of the web page."
