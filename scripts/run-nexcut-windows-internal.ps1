$ErrorActionPreference = 'Stop'
$base = $env:PI_SCRATCH_DIR
if ([string]::IsNullOrWhiteSpace($base) -or (Test-Path -LiteralPath $base)) { throw 'Use a new job-owned scratch directory.' }
New-Item -ItemType Directory -Path $base | Out-Null
$logs = Join-Path $base 'diagnostics'
New-Item -ItemType Directory -Path $logs | Out-Null
$status = @{ version = 1; qualified = $false; phase = 'private-input'; desktopCommit = $env:GITHUB_SHA }
function Run-Native([string]$name, [scriptblock]$action) {
  $script:status.phase = $name
  $global:LASTEXITCODE = 0
  & $action *> (Join-Path $logs ($name + '.log'))
  if ($LASTEXITCODE -ne 0) { throw "Native phase failed: $name" }
  Write-Host "Completed native phase: $name"
}
try {
  $transferJson = $env:NEXCUT_WINDOWS_TRANSFER
  $transfer = $transferJson | ConvertFrom-Json
  if ($transfer.key -cnotmatch '^[a-f0-9]{64}$' -or $transfer.sourceSha256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid private transfer capabilities.' }
  Run-Native 'receive' { node scripts/nexcut-private-build-transfer.mjs receive "$base/input.enc" "$base/source.zip" }
  Remove-Item Env:NEXCUT_WINDOWS_TRANSFER
  Run-Native 'extract' { python -B scripts/prepare-nexcut-windows-kit.py --archive "$base/source.zip" --sha256 $transfer.sourceSha256 --output "$base/source" }
  Run-Native 'producer-tests' { python -B scripts/test_build_nexcut_windows_runtime.py }
  Run-Native 'runtime' { python -B scripts/build-nexcut-windows-runtime.py --engine "$base/source/engine" --licenses "$base/source/licenses" --output "$base/kit" --cache "$base/source/runtime/cache" }
  $status.phase = 'crt-signatures'
  foreach ($dll in (Get-ChildItem "$base/kit/runtime/python" -File -Filter '*140*.dll')) {
    $signature = Get-AuthenticodeSignature -LiteralPath $dll.FullName
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Microsoft Corporation') { throw 'Invalid Microsoft runtime DLL signature.' }
  }
  Run-Native 'assemble' { node scripts/assemble-nexcut-windows-engine.mjs --kit "$base/kit" --output "$env:GITHUB_WORKSPACE/apps/desktop/resources/nexcut-engine" }
  Run-Native 'dependencies' { pnpm install --frozen-lockfile }
  Run-Native 'workspace' {
    foreach ($name in @('shared','i18n','plugin-sdk','agent-host','agent-runtime','computer-use','plugin-devkit','voice-runtime','host-runtime','racp')) {
      pnpm --filter "@pi-desktop/$name" run build
      if ($LASTEXITCODE -ne 0) { throw "Workspace package build failed: $name" }
    }
    if (-not (Test-Path 'packages/shared/dist/index.js')) { throw 'Shared workspace output missing.' }
  }
  Run-Native 'host' { cargo build --release --locked -p host-core }
  # The npm tarball ships both architectures; the x64 lane must not ship arm64 DLLs.
  Remove-Item 'apps/desktop/node_modules/@picovoice/pvrecorder-node/lib/windows/arm64' -Recurse -Force -ErrorAction SilentlyContinue
  Run-Native 'desktop' { pnpm --filter @pi-desktop/desktop run dist:win --x64 --config.nsis.runAfterFinish=false }
  $release = "$env:GITHUB_WORKSPACE/apps/desktop/release"
  Run-Native 'unpacked' { node scripts/verify-nexcut-windows-package.mjs "$release/win-unpacked" }
  $setups = @(Get-ChildItem $release -File -Filter 'NexCut-Setup-*.exe')
  $portables = @(Get-ChildItem $release -File -Filter 'NexCut-Portable-*.exe')
  $zips = @(Get-ChildItem $release -File -Filter 'NexCut-*.zip')
  if ($setups.Count -ne 1 -or $portables.Count -ne 1 -or $zips.Count -ne 1) { throw 'Expected exactly one setup, portable and ZIP.' }
  $install = "$base/Installed NexCut"
  $status.phase = 'install'
  $process = Start-Process -FilePath $setups[0].FullName -ArgumentList @('/S', '/currentuser', "/D=$install") -Wait -PassThru
  if ($process.ExitCode -ne 0) { throw 'NSIS silent install failed.' }
  Run-Native 'installed' { node scripts/verify-nexcut-windows-package.mjs $install }
  Run-Native 'portable' { node scripts/verify-nexcut-windows-package.mjs "$release/win-unpacked" $portables[0].FullName }
  $zipApp = "$base/ZIP NexCut"
  Expand-Archive -LiteralPath $zips[0].FullName -DestinationPath $zipApp
  Run-Native 'zip' { node scripts/verify-nexcut-windows-package.mjs $zipApp }
  $status.qualified = $true
  $status.phase = 'complete'
  New-Item -ItemType Directory -Path "$base/delivery" | Out-Null
  foreach ($file in @($setups[0], $portables[0], $zips[0])) {
    Copy-Item -LiteralPath $file.FullName -Destination "$base/delivery"
    $hash = (Get-FileHash $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $($file.Name)" | Add-Content "$base/delivery/SHA256SUMS.txt"
  }
} catch {
  $_ | Out-String | Set-Content (Join-Path $logs 'failure-private.log')
} finally {
  $status | ConvertTo-Json | Set-Content "$logs/status.json"
  $uninstaller = Get-ChildItem "$base/Installed NexCut" -Filter '*Uninstall*.exe' -File -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($uninstaller) { Start-Process $uninstaller.FullName -ArgumentList '/S' -Wait -ErrorAction Continue | Out-Null }
  $paths = @($logs)
  if ($status.qualified) { $paths += "$base/delivery" }
  Compress-Archive -LiteralPath $paths -DestinationPath "$base/result.zip" -CompressionLevel Fastest
  $env:NEXCUT_WINDOWS_TRANSFER = $transferJson
  & node scripts/nexcut-private-build-transfer.mjs send "$base/result.zip" "$base/result.enc" *> "$base/transfer-private.log"
  $sent = $LASTEXITCODE -eq 0
  if ($sent) { Write-Host 'Encrypted private build result uploaded; no public artifacts created.' }
  Remove-Item -LiteralPath "$env:GITHUB_WORKSPACE/apps/desktop/resources/nexcut-engine" -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $base -Recurse -Force -ErrorAction SilentlyContinue
  if (-not $sent) { throw 'Private result delivery failed; no public fallback is allowed.' }
}
if (-not $status.qualified) { throw "Windows qualification failed in phase $($status.phase); inspect encrypted diagnostics privately." }
Write-Host 'PASS Windows x64 NSIS/portable/ZIP native qualification and private delivery.'
