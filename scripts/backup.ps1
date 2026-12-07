# Resid PostgreSQL Production Backup Script (Windows PowerShell)
# Retention Policy (Archive-Only):
#   - Keeps the last 7 days of compressed dumps locally in ./backups/.
#   - Replicate ./backups/ daily to external encrypted off-site storage before removing old sets.
#   - Never delete live Postgres data volumes as part of maintenance.

param(
  [string]$ComposeFile = "docker-compose.prod.yml",
  [string]$EnvFile = ".env.prod",
  [string]$BackupDir = "backups",
  [int]$RetentionDays = 7
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$pgUser = "resid"
$pgDb = "resid"
if (Test-Path $EnvFile) {
  Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^POSTGRES_USER=(.+)$') { $pgUser = $Matches[1].Trim() }
    if ($_ -match '^POSTGRES_DB=(.+)$') { $pgDb = $Matches[1].Trim() }
  }
}

$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $BackupDir "resid_${pgDb}_${stamp}.sql.gz"
$composeArgs = @("compose", "-f", $ComposeFile)
if (Test-Path $EnvFile) {
  $composeArgs += @("--env-file", $EnvFile)
}
$composeArgs += @("exec", "-T", "postgres", "pg_dump", "-U", $pgUser, "-d", $pgDb, "--no-owner", "--no-privileges", "--compress=gzip:6")

Write-Host "[backup] Creating PostgreSQL backup: $outFile"
$proc = Start-Process -FilePath "docker" -ArgumentList $composeArgs -NoNewWindow -Wait -PassThru -RedirectStandardOutput $outFile
if ($proc.ExitCode -ne 0) {
  Remove-Item -Force -ErrorAction SilentlyContinue $outFile
  throw "pg_dump exited with code $($proc.ExitCode)"
}

$info = Get-Item $outFile
if (-not $info -or $info.Length -lt 64) {
  throw "Backup file appears empty or corrupted: $outFile"
}
$hdr = [System.IO.File]::ReadAllBytes($outFile)[0..1]
if ($hdr[0] -ne 0x1F -or $hdr[1] -ne 0x8B) {
  throw "Backup file is not a valid gzip stream: $outFile"
}
Write-Host "[backup] Verified gzip backup ($($info.Length) bytes): $outFile"

$cutoff = (Get-Date).AddDays(-$RetentionDays)
$oldFiles = Get-ChildItem -Path $BackupDir -Filter "resid_*.sql.gz" | Where-Object { $_.LastWriteTime -lt $cutoff }
foreach ($f in $oldFiles) {
  Write-Host "[backup] Pruning local snapshot older than $RetentionDays days: $($f.Name)"
  Remove-Item -Force $f.FullName
}
