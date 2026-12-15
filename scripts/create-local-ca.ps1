param(
  [string]$LanIp = "",
  [int]$HttpsPort = $(if ($env:CADDY_HTTPS_PORT) { [int]$env:CADDY_HTTPS_PORT } else { 443 }),
  [switch]$SkipStoreTrust
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($LanIp)) {
  $candidates = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -notlike '127.*' -and
      $_.IPAddress -notlike '169.254.*' -and
      $_.InterfaceAlias -notmatch 'vEthernet|WSL|Loopback|Docker|Tailscale|ZeroTier|W-UI|VPN|WireGuard|Wintun|TUN|TAP'
    }

  $preferred = $candidates | Where-Object { $_.InterfaceAlias -match '^(Wi-?Fi|Ethernet|LAN)' } | Sort-Object InterfaceMetric | Select-Object -First 1 -ExpandProperty IPAddress
  if (-not $preferred) {
    $preferred = $candidates | Sort-Object InterfaceMetric | Select-Object -First 1 -ExpandProperty IPAddress
  }
  if ([string]::IsNullOrWhiteSpace($preferred)) {
    throw "Could not auto-detect LAN IPv4. Re-run with -LanIp <YOUR_LAN_IP>"
  }
  $LanIp = $preferred
}

Write-Host "==> Generating Local LAN CA + TLS cert for IP: $LanIp" -ForegroundColor Cyan

$opensslCmd = Get-Command openssl -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $opensslCmd) {
  $candidates = @(
    "C:\Program Files\Git\usr\bin\openssl.exe",
    "C:\Program Files\Git\mingw64\bin\openssl.exe"
  )
  foreach ($cand in $candidates) {
    if (Test-Path $cand) {
      $opensslCmd = $cand
      break
    }
  }
}
if (-not $opensslCmd) {
  throw "OpenSSL binary not found. Install Git for Windows or add openssl.exe to PATH."
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$certsDir = Join-Path $repoRoot "certs"
New-Item -ItemType Directory -Force -Path $certsDir | Out-Null

$caSubject = "CN=Resid Local LAN Root CA,O=Resid Gateway,C=IR"
$now = Get-Date

$caCert = New-SelfSignedCertificate `
  -Type Custom `
  -Subject $caSubject `
  -KeyUsage CertSign, CRLSign, DigitalSignature `
  -KeyExportPolicy Exportable `
  -KeyAlgorithm RSA `
  -KeyLength 2048 `
  -HashAlgorithm SHA256 `
  -CertStoreLocation "Cert:\CurrentUser\My" `
  -TextExtension @("2.5.29.19={critical}{text}ca=true&pathlength=0") `
  -NotBefore $now.AddMinutes(-5) `
  -NotAfter $now.AddYears(10)

# Export Root CA PEM for Android phone install & curl --cacert
$caBytes = $caCert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Cert)
$caBase64 = [Convert]::ToBase64String($caBytes, [Base64FormattingOptions]::InsertLineBreaks)
$caPem = "-----BEGIN CERTIFICATE-----`n$($caBase64 -replace "`r`n", "`n")`n-----END CERTIFICATE-----`n"
$caCrtPath = Join-Path $certsDir "resid-local-ca.crt"
[System.IO.File]::WriteAllText($caCrtPath, $caPem, [System.Text.UTF8Encoding]::new($false))

# Issue server leaf certificate signed by the local Root CA with IP SANs
$leafCert = New-SelfSignedCertificate `
  -Type Custom `
  -Signer $caCert `
  -Subject "CN=$LanIp" `
  -KeyUsage DigitalSignature, KeyEncipherment `
  -KeyExportPolicy Exportable `
  -KeyAlgorithm RSA `
  -KeyLength 2048 `
  -HashAlgorithm SHA256 `
  -CertStoreLocation "Cert:\CurrentUser\My" `
  -TextExtension @(
    "2.5.29.17={text}IPAddress=$LanIp&IPAddress=127.0.0.1&DNS=localhost",
    "2.5.29.37={text}1.3.6.1.5.5.7.3.1"
  ) `
  -NotBefore $now.AddMinutes(-5) `
  -NotAfter $now.AddYears(2)

$pfxPath = Join-Path $certsDir "tmp-lan-leaf.pfx"
$pfxPassPlain = "ResidTmpPfx!2026"
$pfxPassword = ConvertTo-SecureString -String $pfxPassPlain -Force -AsPlainText
Export-PfxCertificate -Cert $leafCert -FilePath $pfxPath -Password $pfxPassword | Out-Null

$leafRawPath = Join-Path $certsDir "tmp-leaf-raw.crt"
$leafPemPath = Join-Path $certsDir "tmp-leaf.crt"
$tmpKeyPath = Join-Path $certsDir "tmp-leaf.key"
$serverKeyPath = Join-Path $certsDir "lan-server.key"
$serverCrtPath = Join-Path $certsDir "lan-server.crt"

try {
  & $opensslCmd pkcs12 -in $pfxPath -clcerts -nokeys -passin "pass:$pfxPassPlain" -out $leafRawPath 2>$null
  if ($LASTEXITCODE -ne 0) {
    throw "OpenSSL failed extracting leaf cert from PFX"
  }
  & $opensslCmd x509 -in $leafRawPath -outform PEM -out $leafPemPath
  if ($LASTEXITCODE -ne 0) {
    throw "OpenSSL failed converting leaf cert to PEM"
  }
  & $opensslCmd pkcs12 -in $pfxPath -nocerts -nodes -passin "pass:$pfxPassPlain" -out $tmpKeyPath 2>$null
  if ($LASTEXITCODE -ne 0) {
    throw "OpenSSL failed extracting private key from PFX"
  }
  & $opensslCmd pkey -in $tmpKeyPath -out $serverKeyPath
  if ($LASTEXITCODE -ne 0) {
    throw "OpenSSL failed normalizing server private key"
  }

  $leafPem = [System.IO.File]::ReadAllText($leafPemPath) -replace "`r`n", "`n"
  $fullChain = "$($leafPem.TrimEnd())`n$caPem"
  [System.IO.File]::WriteAllText($serverCrtPath, $fullChain, [System.Text.UTF8Encoding]::new($false))
}
finally {
  Remove-Item $pfxPath, $leafRawPath, $leafPemPath, $tmpKeyPath -Force -ErrorAction SilentlyContinue
  Remove-Item "Cert:\CurrentUser\My\$($leafCert.Thumbprint)" -ErrorAction SilentlyContinue
  Remove-Item "Cert:\CurrentUser\My\$($caCert.Thumbprint)" -ErrorAction SilentlyContinue
}

$lanCaddy = @"
:443 {
	tls /etc/caddy/certs/lan-server.crt /etc/caddy/certs/lan-server.key
	header Strict-Transport-Security "max-age=31536000; includeSubDomains"
	import resid_routes
}
"@ -replace "`r`n", "`n"

$lanCaddyPath = Join-Path $certsDir "lan-tls.caddy"
[System.IO.File]::WriteAllText($lanCaddyPath, $lanCaddy, [System.Text.UTF8Encoding]::new($false))

$trustedInStore = $false
if (-not $SkipStoreTrust) {
  Write-Host "==> Importing Root CA into Cert:\CurrentUser\Root (click Yes if Windows prompts)..." -ForegroundColor Yellow
  & certutil.exe -user -addstore Root $caCrtPath | Out-Null
  if ($LASTEXITCODE -eq 0) {
    $trustedInStore = $true
  }
}

Write-Host ""
Write-Host "OK! Local LAN CA & TLS assets generated in certs/:" -ForegroundColor Green
Write-Host "  Root CA (Android): certs\resid-local-ca.crt"
Write-Host "  Server cert chain: certs\lan-server.crt"
Write-Host "  Server key       : certs\lan-server.key"
Write-Host "  Caddy LAN config : certs\lan-tls.caddy"
Write-Host "  Windows Trust    : $(if ($trustedInStore) { 'Installed in Cert:\CurrentUser\Root' } else { 'Skipped/Pending (use certutil -user -addstore Root certs\resid-local-ca.crt or --cacert certs\resid-local-ca.crt)' })"
Write-Host ""
Write-Host "Next steps for Release APK on your phone:" -ForegroundColor Yellow
Write-Host "  1) Copy certs\resid-local-ca.crt to phone (adb push certs\resid-local-ca.crt /sdcard/Download/)"
Write-Host "  2) On phone: Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate"
$portSuffix = if ($HttpsPort -ne 443) { ":$HttpsPort" } else { "" }
Write-Host "  3) Start prod Caddy stack: .\scripts\up-prod.ps1"
Write-Host "  4) Enter Server URL in Resid app: https://$LanIp$portSuffix/api"
