param(
  [string]$ApiUrl = "http://127.0.0.1:3001",
  [string]$Bank = "melli",
  [long]$BaseAmountRial = 20000,
  [long]$ExactAmountRial = 0,
  [string]$DeviceId = "",
  [string]$DeviceSecret = "",
  [string]$ApiId = "",
  [string]$ApiSecret = "",
  [string]$Sender = "",
  [string]$CustomBody = "",
  [switch]$NoCreateOrder,
  [switch]$InsecureTls
)

$ErrorActionPreference = "Stop"

if ($InsecureTls) {
  [System.Net.ServicePointManager]::ServerCertificateValidationCallback = { $true }
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $repoRoot ".env"
$envMap = @{}
if (Test-Path $envPath) {
  foreach ($rawLine in Get-Content $envPath) {
    $line = $rawLine.Trim()
    if (-not $line -or $line.StartsWith("#")) { continue }
    $idx = $line.IndexOf("=")
    if ($idx -gt 0) {
      $k = $line.Substring(0, $idx).Trim()
      $v = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
      $envMap[$k] = $v
    }
  }
}

# Resolve demo device & merchant HMAC API key automatically from local dev DB if not supplied
$cardLast4 = "1234"
if ([string]::IsNullOrWhiteSpace($DeviceId) -or [string]::IsNullOrWhiteSpace($DeviceSecret) -or (([string]::IsNullOrWhiteSpace($ApiId) -or [string]::IsNullOrWhiteSpace($ApiSecret)) -and -not $NoCreateOrder -and $Bank -ne "rounded" -and $ExactAmountRial -eq 0)) {
  $dbUrl = if ($env:DATABASE_URL) { $env:DATABASE_URL } elseif ($envMap["DATABASE_URL"]) { $envMap["DATABASE_URL"] } else { "postgresql://resid:resid_dev_password@127.0.0.1:5433/resid" }
  $encKey = if ($env:APP_ENCRYPTION_KEY) { $env:APP_ENCRYPTION_KEY } elseif ($envMap["APP_ENCRYPTION_KEY"]) { $envMap["APP_ENCRYPTION_KEY"] } else { "change-me-app-encryption-key-min-32-chars" }

  $nodeJs = @"
const { createRequire } = require('node:module');
const path = require('node:path');
const repoRoot = process.argv[1];
const dbUrl = process.argv[2];
const encKey = process.argv[3];
const requireDb = createRequire(path.join(repoRoot, 'packages', 'db', 'package.json'));
const requireShared = createRequire(path.join(repoRoot, 'packages', 'shared', 'package.json'));
const { Pool } = requireDb('pg');
const { openSecret } = requireShared('@resid/shared/server');
(async () => {
  const pool = new Pool({ connectionString: dbUrl, connectionTimeoutMillis: 3000 });
  try {
    const dev = (await pool.query("SELECT d.id, d.hmac_secret_hash, c.card_number_masked FROM devices d JOIN cards c ON c.id = d.card_id WHERE d.status = 'active' AND d.hmac_secret_hash IS NOT NULL ORDER BY d.created_at ASC LIMIT 1")).rows[0];
    const key = (await pool.query("SELECT key_id, key_secret_hash FROM api_keys WHERE revoked_at IS NULL ORDER BY created_at ASC LIMIT 1")).rows[0];
    const out = {
      deviceId: dev ? dev.id : '',
      deviceSecret: dev ? openSecret(dev.hmac_secret_hash, encKey) : '',
      cardMasked: dev ? dev.card_number_masked : '',
      apiId: key ? key.key_id : '',
      apiSecret: key ? openSecret(key.key_secret_hash, encKey) : '',
    };
    console.log(JSON.stringify(out));
  } finally {
    await pool.end();
  }
})();
"@
  $b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($nodeJs))
  $resolvedRaw = & node -e "eval(Buffer.from('$b64','base64').toString('utf8'))" $repoRoot $dbUrl $encKey
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to resolve device/api-key automatically. Pass -DeviceId and -DeviceSecret explicitly."
  }
  $resolved = $resolvedRaw | ConvertFrom-Json
  if ([string]::IsNullOrWhiteSpace($DeviceId)) { $DeviceId = $resolved.deviceId }
  if ([string]::IsNullOrWhiteSpace($DeviceSecret)) { $DeviceSecret = $resolved.deviceSecret }
  if ([string]::IsNullOrWhiteSpace($ApiId)) { $ApiId = $resolved.apiId }
  if ([string]::IsNullOrWhiteSpace($ApiSecret)) { $ApiSecret = $resolved.apiSecret }
  if ($resolved.cardMasked) {
    $digitsOnly = ($resolved.cardMasked -replace '\D', '')
    if ($digitsOnly.Length -ge 4) {
      $cardLast4 = $digitsOnly.Substring($digitsOnly.Length - 4)
    }
  }
}

if ([string]::IsNullOrWhiteSpace($DeviceId) -or [string]::IsNullOrWhiteSpace($DeviceSecret)) {
  throw "Missing device credentials. Run pnpm db:seed or pass -DeviceId and -DeviceSecret."
}

$BaseUrl = $ApiUrl.TrimEnd("/")

function Invoke-MerchantHmac {
  param(
    [string]$Method,
    [string]$Path,
    [string]$RawJsonBody = ""
  )
  $ts = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
  $signingInput = "$RawJsonBody$ts"
  $hmac = [System.Security.Cryptography.HMACSHA256]::new([System.Text.Encoding]::UTF8.GetBytes($ApiSecret))
  $sigBytes = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($signingInput))
  $sigHex = ([System.BitConverter]::ToString($sigBytes) -replace '-', '').ToLowerInvariant()
  $headers = @{
    "X-Api-Id"    = $ApiId
    "X-Timestamp" = $ts
    "X-Signature" = $sigHex
  }
  if ($Method -eq "Post") {
    $headers["Content-Type"] = "application/json; charset=utf-8"
    $utf8Bytes = [System.Text.Encoding]::UTF8.GetBytes($RawJsonBody)
    return Invoke-RestMethod -Uri "$BaseUrl$Path" -Method Post -Headers $headers -Body $utf8Bytes
  }
  return Invoke-RestMethod -Uri "$BaseUrl$Path" -Method Get -Headers $headers
}

function Invoke-DeviceHmacPost {
  param(
    [string]$Path,
    [hashtable]$PayloadObj
  )
  $jsonBody = ($PayloadObj | ConvertTo-Json -Depth 10 -Compress)
  $ts = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
  $nonce = [Guid]::NewGuid().ToString("N")
  $signingInput = "$ts$nonce$jsonBody"

  $hmac = [System.Security.Cryptography.HMACSHA256]::new([System.Text.Encoding]::UTF8.GetBytes($DeviceSecret))
  $sigBytes = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($signingInput))
  $sigHex = ([System.BitConverter]::ToString($sigBytes) -replace '-', '').ToLowerInvariant()

  $headers = @{
    "Content-Type" = "application/json; charset=utf-8"
    "X-Device-Id"  = $DeviceId
    "X-Timestamp"  = $ts
    "X-Nonce"      = $nonce
    "X-Signature"  = $sigHex
  }
  $utf8Bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonBody)
  $resp = Invoke-RestMethod -Uri "$BaseUrl$Path" -Method Post -Headers $headers -Body $utf8Bytes
  return $resp
}

$createdOrder = $null
$targetAmountRial = $ExactAmountRial

if ($Bank -eq "rounded" -and $targetAmountRial -eq 0) {
  $targetAmountRial = 50000
}
elseif (-not $NoCreateOrder -and $targetAmountRial -eq 0) {
  if ([string]::IsNullOrWhiteSpace($ApiId) -or [string]::IsNullOrWhiteSpace($ApiSecret)) {
    throw "Cannot create order without -ApiId and -ApiSecret. Pass them or use -ExactAmountRial <amount> -NoCreateOrder."
  }
  $orderRef = "SIM-" + (Get-Date -Format "yyyyMMddHHmmss") + "-" + (Get-Random -Minimum 100 -Maximum 999)
  $orderBody = @{
    merchant_order_ref = $orderRef
    base_amount_rial   = $BaseAmountRial
    metadata           = @{ source = "simulate-sms.ps1" }
  } | ConvertTo-Json -Compress
  $createdOrder = Invoke-MerchantHmac -Method "Post" -Path "/v1/orders" -RawJsonBody $orderBody
  $targetAmountRial = [long]$createdOrder.total_amount_rial
  Write-Host "1) Created Order: id=$($createdOrder.order_id) ref=$orderRef base=$BaseAmountRial unique_total=$targetAmountRial Rial (card=*$cardLast4)" -ForegroundColor Cyan
}
elseif ($targetAmountRial -eq 0) {
  $targetAmountRial = $BaseAmountRial
}

# Keep device online via heartbeat
$hbResp = Invoke-DeviceHmacPost -Path "/v1/device/heartbeat" -PayloadObj @{
  battery      = 95
  network      = "wifi"
  notif_access = $true
  app_version  = "1.0.1"
  version_code = 2
}
Write-Host "2) Heartbeat OK: server_time=$($hbResp.server_time)" -ForegroundColor DarkGray

$formattedAmount = $targetAmountRial.ToString("N0", [System.Globalization.CultureInfo]::InvariantCulture)
$bankLower = $Bank.ToLowerInvariant()
if ([string]::IsNullOrWhiteSpace($Sender)) {
  $Sender = switch ($bankLower) {
    "mellat"   { "BankMellat" }
    "blubank"  { "BluBank" }
    "saman"    { "SamanBank" }
    "tejarat"  { "TejaratBank" }
    "pasargad" { "Pasargad" }
    "sepah"    { "BankSepah" }
    "digipay"  { "DigiPay" }
    default    { "BankMelli" }
  }
}

$smsBody = if (-not [string]::IsNullOrWhiteSpace($CustomBody)) {
  $CustomBody
} else {
  switch ($bankLower) {
    "mellat" {
      "بانک ملت`nواریز مبلغ $formattedAmount ریال به کارت *$cardLast4`nمانده: 15,000,000 ریال"
    }
    "blubank" {
      "بلوبانک سامان`nمبلغ $formattedAmount ریال به کارت *$cardLast4 واریز شد`nپیگیری: SIM991"
    }
    "saman" {
      "بانک سامان`nواریز مبلغ $formattedAmount ریال به کارت $cardLast4`nشماره پیگیری: 882104"
    }
    "rounded" {
      "بانک ملی ایران`nواریز به حساب 03105589`nمبلغ: $formattedAmount ریال`nمانده: 12,500,000 ریال"
    }
    default {
      "بانک ملی ایران`nانتقال به کارت *$cardLast4`nمبلغ: $formattedAmount ریال`nمانده: 25,000,000 ریال"
    }
  }
}

$bankTs = [DateTimeOffset]::UtcNow.ToString("o")
$ingestPayload = @{
  source       = "sms"
  sender       = $Sender
  package_name = $null
  body         = $smsBody
  bank_ts      = $bankTs
}

Write-Host "3) Posting synthetic $bankLower SMS (sender=$Sender amount=$targetAmountRial Rial) -> $BaseUrl/v1/ingest" -ForegroundColor Yellow
$ingestResp = Invoke-DeviceHmacPost -Path "/v1/ingest" -PayloadObj $ingestPayload
Write-Host "   Ingest Response:" -ForegroundColor Green
Write-Host ($ingestResp | ConvertTo-Json -Depth 5)

if ($createdOrder) {
  $orderCheck = Invoke-MerchantHmac -Method "Get" -Path "/v1/orders/$($createdOrder.order_id)"
  $orderObj = if ($orderCheck.order) { $orderCheck.order } else { $orderCheck }
  Write-Host "4) Order Status: status=$($orderObj.status) paid_at=$($orderObj.paid_at)" -ForegroundColor Cyan
}
