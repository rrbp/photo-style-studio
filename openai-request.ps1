param(
  [Parameter(Mandatory = $true)][string]$RequestPath,
  [Parameter(Mandatory = $true)][string]$ResponsePath,
  [Parameter(Mandatory = $true)][string]$StatusPath,
  [Parameter(Mandatory = $true)][string]$RequestUrl
)

$ErrorActionPreference = "Stop"
$headers = @{ Authorization = "Bearer $env:RELAY_API_KEY" }
$requestBody = [System.IO.File]::ReadAllText($RequestPath)

try {
  $response = Invoke-WebRequest -UseBasicParsing -Method Post -Uri $RequestUrl -Headers $headers -ContentType "application/json" -Body $requestBody -TimeoutSec 600
  [System.IO.File]::WriteAllText($ResponsePath, $response.Content)
  [System.IO.File]::WriteAllText($StatusPath, [string][int]$response.StatusCode)
} catch {
  $status = 500
  if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = [int]$_.Exception.Response.StatusCode }
  $content = if ($_.ErrorDetails.Message) { $_.ErrorDetails.Message } else { '{"error":{"message":"OpenAI request failed"}}' }
  [System.IO.File]::WriteAllText($ResponsePath, $content)
  [System.IO.File]::WriteAllText($StatusPath, [string]$status)
}
