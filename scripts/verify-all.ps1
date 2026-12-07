<#
.SYNOPSIS
End-to-end verification gate for the Resid monorepo (API, Admin, Shared, DB, Android).
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$PnpmCmd = (Get-Command pnpm.cmd -ErrorAction Stop).Source

function Invoke-Checked {
    param(
        [Parameter(Mandatory = $true)][string]$Title,
        [Parameter(Mandatory = $true)][scriptblock]$Command
    )
    Write-Host "`n=== [$Title] ===" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw "Step failed ($Title) with exit code $LASTEXITCODE"
    }
}

Push-Location $Root
try {
    Invoke-Checked 'Build workspace libraries (@resid/shared, @resid/db, @resid/sdk)' {
        & $PnpmCmd --filter @resid/shared build
        if ($LASTEXITCODE -ne 0) { return }
        & $PnpmCmd --filter @resid/db build
        if ($LASTEXITCODE -ne 0) { return }
        & $PnpmCmd --filter @resid/sdk build
    }

    Invoke-Checked 'ESLint across all packages' {
        & $PnpmCmd lint
    }

    Invoke-Checked 'TypeScript typecheck across all packages' {
        & $PnpmCmd typecheck
    }

    Invoke-Checked 'Admin unit tests (@resid/admin)' {
        & $PnpmCmd --filter @resid/admin test
    }

    Invoke-Checked 'TypeScript SDK tests (@resid/sdk)' {
        & $PnpmCmd --filter @resid/sdk test
    }

    Invoke-Checked 'Python SDK tests (resid-sdk)' {
        $pytestCache = Join-Path $env:TEMP 'resid-pytest-cache'
        python -m pytest packages/sdk-py/tests -o "cache_dir=$pytestCache" -v
    }

    Invoke-Checked 'API unit tests & V8 coverage (@resid/api)' {
        & $PnpmCmd --filter @resid/api exec vitest run --config vitest.config.ts --coverage
    }

    Invoke-Checked 'API integration tests (Testcontainers Postgres + Redis)' {
        & $PnpmCmd --filter @resid/api test:integration
    }

    Invoke-Checked 'Bank parser 21-bank corpus check' {
        & $PnpmCmd --filter @resid/db exec tsx ../../scripts/test-bank-samples.ts
    }

    Invoke-Checked 'Dependency audit (high/critical)' {
        & $PnpmCmd audit --audit-level=high
    }

    Invoke-Checked 'Duplication check (jscpd < 5%)' {
        & $PnpmCmd exec jscpd apps/api/src --threshold 5
    }

    Invoke-Checked 'Dead code check (knip @resid/api)' {
        & $PnpmCmd exec knip --workspace apps/api
    }

    Invoke-Checked 'Source hygiene: zero eslint-disable, GlobalScope, SDK logging, or live private keys' {
        $tsFiles = Get-ChildItem -Path apps/api/src, apps/admin/src, apps/checkout/src, packages -Recurse -File -Include *.ts, *.tsx, *.js, *.mjs |
            Where-Object { $_.FullName -notmatch '\\(dist|node_modules|\.next|public)\\' }
        $disableHits = $tsFiles | Select-String -Pattern 'eslint-disable'
        if ($disableHits) {
            $disableHits | ForEach-Object { Write-Host $_ -ForegroundColor Red }
            throw 'Found forbidden eslint-disable comment'
        }

        $sdkFiles = Get-ChildItem -Path packages/sdk-ts/src, packages/sdk-py/src -Recurse -File -Include *.ts, *.py
        $sdkLeakHits = $sdkFiles | Select-String -Pattern 'console\.(log|debug|info)\(|\bprint\(|rsk_live_|rwh_[0-9a-f]{12,}'
        if ($sdkLeakHits) {
            $sdkLeakHits | ForEach-Object { Write-Host $_ -ForegroundColor Red }
            throw 'Found forbidden stdout logging or hardcoded credential pattern in SDK sources'
        }

        $ktFiles = Get-ChildItem -Path apps/android/app/src/main -Recurse -File -Include *.kt
        $globalScopeHits = $ktFiles | Select-String -Pattern '\bGlobalScope\b'
        if ($globalScopeHits) {
            $globalScopeHits | ForEach-Object { Write-Host $_ -ForegroundColor Red }
            throw 'Found forbidden GlobalScope usage in Android main sources'
        }

        $srcFiles = @($tsFiles) + @($ktFiles)
        $secretHits = $srcFiles | Select-String -Pattern '-----BEGIN ([A-Z ]+)?PRIVATE KEY-----'
        if ($secretHits) {
            $secretHits | ForEach-Object { Write-Host $_ -ForegroundColor Red }
            throw 'Found private key material in source files'
        }
        Write-Host 'Hygiene checks passed (0 eslint-disable, 0 GlobalScope, 0 leaked private keys).'
    }

    Invoke-Checked 'Full monorepo production build' {
        & $PnpmCmd build
    }

    if (-not $env:JAVA_HOME) {
        $defaultJdk = 'C:\Users\Abolfazl\.jdks\jbr-21.0.11'
        if (Test-Path $defaultJdk) { $env:JAVA_HOME = $defaultJdk }
    }
    if (-not $env:ANDROID_HOME) {
        $defaultSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
        if (Test-Path $defaultSdk) { $env:ANDROID_HOME = $defaultSdk }
    }
    if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) {
        throw 'ANDROID_HOME is not configured or missing'
    }

    $buildToolsRoot = Join-Path $env:ANDROID_HOME 'build-tools'
    $latestBuildTools = Get-ChildItem -Path $buildToolsRoot -Directory |
        Sort-Object Name -Descending |
        Where-Object { Test-Path (Join-Path $_.FullName 'aapt2.exe') } |
        Select-Object -First 1
    if (-not $latestBuildTools) {
        throw "Could not find Android build-tools with aapt2.exe under $buildToolsRoot"
    }
    $aapt2 = Join-Path $latestBuildTools.FullName 'aapt2.exe'
    $apksigner = Join-Path $latestBuildTools.FullName 'apksigner.bat'

    Push-Location (Join-Path $Root 'apps\android')
    try {
        Invoke-Checked 'Android unit tests, debug APK, :bank-notif-test APK, release APK' {
            & .\gradlew.bat :app:testDebugUnitTest :app:assembleDebug :bank-notif-test:assembleDebug :app:assembleRelease
        }
    } finally {
        Pop-Location
    }

    Invoke-Checked 'Android JUnit XML summary' {
        $xmlFiles = Get-ChildItem -Path 'apps\android\app\build\test-results\testDebugUnitTest' -Filter 'TEST-*.xml'
        if (-not $xmlFiles) { throw 'No Android JUnit XML test results found' }
        $total = 0; $failures = 0; $errors = 0; $skipped = 0
        foreach ($f in $xmlFiles) {
            [xml]$doc = Get-Content $f.FullName
            $suite = $doc.testsuite
            $t = [int]$suite.tests
            $fl = [int]$suite.failures
            $er = [int]$suite.errors
            $sk = [int]$suite.skipped
            Write-Host ("  {0}: tests={1} failures={2} errors={3} skipped={4}" -f $suite.name, $t, $fl, $er, $sk)
            $total += $t; $failures += $fl; $errors += $er; $skipped += $sk
        }
        Write-Host "Android total: $total passed / $($failures + $errors) failed / $skipped skipped"
        if ($total -le 0 -or $failures -gt 0 -or $errors -gt 0 -or $skipped -gt 0) {
            throw 'Android unit tests had failures, errors, skips, or zero tests'
        }
    }

    $debugApk = 'apps\android\app\build\outputs\apk\debug\app-debug.apk'
    $releaseApk = 'apps\android\app\build\outputs\apk\release\app-release.apk'

    foreach ($apk in @($debugApk, $releaseApk)) {
        Invoke-Checked "APK permission audit ($apk)" {
            $perms = & $aapt2 dump permissions $apk
            if ($LASTEXITCODE -ne 0) { return }
            $perms | ForEach-Object { Write-Host "  $_" }
            if (-not ($perms | Select-String -SimpleMatch 'android.permission.RECEIVE_SMS')) {
                throw "Missing android.permission.RECEIVE_SMS in $apk"
            }
            if ($perms | Select-String -SimpleMatch 'android.permission.READ_SMS') {
                throw "Forbidden android.permission.READ_SMS found in $apk"
            }
        }
    }

    Invoke-Checked 'Verify :bank-notif-test is excluded from release APK' {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $zip = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path $releaseApk))
        try {
            $hits = $zip.Entries | Where-Object { $_.FullName -match 'banknotifier|BankNotifReceiver' }
            if ($hits) {
                $hits | ForEach-Object { Write-Host $_.FullName -ForegroundColor Red }
                throw 'Test notifier class leaked into release APK'
            }
            Write-Host 'Verified: 0 banknotifier/BankNotifReceiver entries in app-release.apk'
        } finally {
            $zip.Dispose()
        }
    }

    Invoke-Checked 'Verify release APK v1/v2/v3/v4 signature' {
        & $apksigner verify --print-certs $releaseApk
    }

    Write-Host "`nALL VERIFICATION GATES PASSED." -ForegroundColor Green
} finally {
    Pop-Location
}
