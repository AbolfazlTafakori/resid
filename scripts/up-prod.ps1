param(
  [int]$HttpPort = 0,
  [int]$HttpsPort = 0,
  [switch]$Build,
  [string]$EnvFile = ".env.prod",
  [string]$ComposeFile = "docker-compose.prod.yml"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
  function Read-EnvValue([string]$Path, [string]$Key) {
    if (-not (Test-Path $Path)) { return "" }
    foreach ($line in Get-Content $Path) {
      if ($line -match ("^" + [regex]::Escape($Key) + "=(.*)$")) {
        return $Matches[1].Trim()
      }
    }
    return ""
  }

  function Get-OwnCaddyHostPort([int]$ContainerPort) {
    $args = @("compose", "-f", $ComposeFile)
    if (Test-Path "docker-compose.override.yml") { $args += @("-f", "docker-compose.override.yml") }
    if (Test-Path $EnvFile) { $args += @("--env-file", $EnvFile) }
    $args += @("port", "caddy", "$ContainerPort")
    try {
      $out = & docker @args 2>$null
      if ($LASTEXITCODE -eq 0 -and $out) {
        $portPart = ($out | Select-Object -First 1).Split(":")[-1].Trim()
        if ($portPart -match '^\d+$') { return [int]$portPart }
      }
    } catch {}
    return 0
  }

  function Test-TcpPortFree([int]$Port) {
    $listener = $null
    try {
      $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $Port)
      $listener.Start()
      return $true
    } catch {
      return $false
    } finally {
      if ($listener) { try { $listener.Stop() } catch {} }
    }
  }

  function Resolve-FreePort([int]$Desired, [int]$FallbackStart, [int]$Avoid, [int]$OwnPort) {
    if ($OwnPort -gt 0 -and $Desired -eq $OwnPort -and $Desired -ne $Avoid) { return $Desired }
    if ($Desired -ne $Avoid -and (Test-TcpPortFree $Desired)) { return $Desired }
    for ($p = $FallbackStart; $p -le ($FallbackStart + 50); $p++) {
      if ($p -eq $Avoid) { continue }
      if (($OwnPort -gt 0 -and $p -eq $OwnPort) -or (Test-TcpPortFree $p)) {
        return $p
      }
    }
    return $FallbackStart
  }

  $savedHttp = Read-EnvValue $EnvFile "CADDY_HTTP_PORT"
  $savedHttps = Read-EnvValue $EnvFile "CADDY_HTTPS_PORT"
  $envHttp = if ($env:CADDY_HTTP_PORT) { [int]$env:CADDY_HTTP_PORT } else { 0 }
  $envHttps = if ($env:CADDY_HTTPS_PORT) { [int]$env:CADDY_HTTPS_PORT } else { 0 }

  $desiredHttp = if ($HttpPort -gt 0) { $HttpPort } elseif ($envHttp -gt 0) { $envHttp } elseif ($savedHttp -match '^\d+$') { [int]$savedHttp } else { 80 }
  $desiredHttps = if ($HttpsPort -gt 0) { $HttpsPort } elseif ($envHttps -gt 0) { $envHttps } elseif ($savedHttps -match '^\d+$') { [int]$savedHttps } else { 443 }

  $ownHttp = Get-OwnCaddyHostPort 80
  $ownHttps = Get-OwnCaddyHostPort 443

  $resolvedHttp = if ($HttpPort -gt 0) { $HttpPort } else { Resolve-FreePort $desiredHttp 8080 0 $ownHttp }
  if ($resolvedHttp -ne $desiredHttp) {
    Write-Host "[up-prod] Host port $desiredHttp is in use -> falling back to HTTP port $resolvedHttp" -ForegroundColor Yellow
  }

  $resolvedHttps = if ($HttpsPort -gt 0) { $HttpsPort } else { Resolve-FreePort $desiredHttps 8443 $resolvedHttp $ownHttps }
  if ($resolvedHttps -ne $desiredHttps) {
    Write-Host "[up-prod] Host port $desiredHttps is in use -> falling back to HTTPS port $resolvedHttps" -ForegroundColor Yellow
  }

  $env:CADDY_HTTP_PORT = "$resolvedHttp"
  $env:CADDY_HTTPS_PORT = "$resolvedHttps"

  if (-not (Test-Path $EnvFile)) {
    Write-Host "[up-prod] WARNING: $EnvFile not found; copy .env.prod.example to .env.prod first for real secrets." -ForegroundColor Yellow
  }

  $composeArgs = @("compose", "-f", $ComposeFile)
  if (Test-Path "docker-compose.override.yml") { $composeArgs += @("-f", "docker-compose.override.yml") }
  if (Test-Path $EnvFile) { $composeArgs += @("--env-file", $EnvFile) }
  $composeArgs += @("up", "-d")
  if ($Build) { $composeArgs += "--build" }

  Write-Host "[up-prod] Starting Resid stack (CADDY_HTTP_PORT=$resolvedHttp, CADDY_HTTPS_PORT=$resolvedHttps)..." -ForegroundColor Cyan
  & docker @composeArgs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  $httpUrl = if ($resolvedHttp -eq 80) { "http://localhost" } else { "http://localhost:$resolvedHttp" }
  $httpsUrl = if ($resolvedHttps -eq 443) { "https://localhost" } else { "https://localhost:$resolvedHttps" }
  Write-Host "[up-prod] Stack is up:" -ForegroundColor Green
  Write-Host "  Panel/Admin (HTTP) : $httpUrl"
  Write-Host "  Panel/Admin (HTTPS): $httpsUrl"
  Write-Host "  API base (HTTP)    : $httpUrl/api"
}
finally {
  Pop-Location
}
