param(
    [Parameter(Mandatory = $false)]
    [string]$VersionName
)

$ErrorActionPreference = "Stop"
$propFile = Join-Path $PSScriptRoot "..\apps\android\version.properties"
if (-not (Test-Path $propFile)) {
    throw "Missing $propFile"
}

$lines = Get-Content $propFile
$code = 1
$name = "1.0.0"
foreach ($line in $lines) {
    if ($line -match '^VERSION_CODE=(\d+)$') { $code = [int]$Matches[1] }
    if ($line -match '^VERSION_NAME=(.+)$') { $name = $Matches[1].Trim() }
}

$nextCode = $code + 1
if (-not $VersionName) {
    $parts = $name.Split('.')
    if ($parts.Length -eq 3 -and ($parts[2] -as [int]) -ne $null) {
        $VersionName = "$($parts[0]).$($parts[1]).$([int]$parts[2] + 1)"
    } else {
        $VersionName = $name
    }
}

$content = "VERSION_CODE=$nextCode`nVERSION_NAME=$VersionName`n"
[System.IO.File]::WriteAllText($propFile, $content, [System.Text.UTF8Encoding]::new($false))

Write-Output "Bumped Android version to VERSION_CODE=$nextCode VERSION_NAME=$VersionName"
