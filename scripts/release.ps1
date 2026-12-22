# Builds the signed installer and latest.json, the file installed copies read to find updates.
# Publishes nothing: it prints the command that does.
#
# The private signing key comes from $env:TAURI_SIGNING_PRIVATE_KEY or, if that is empty, from the
# clipboard. It is never written to disk. Without this key existing users cannot be updated.
param([string]$Notes = '')
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)

$version = (Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json).version
if ((Get-Content src-tauri/Cargo.toml -Raw) -notmatch "(?m)^version = `"$([regex]::Escape($version))`"") {
    throw "Cargo.toml and tauri.conf.json have different versions ($version in tauri.conf.json)"
}
if (git tag --list "v$version") { throw "v$version is already released. Raise the version in both files." }

$fromClipboard = -not $env:TAURI_SIGNING_PRIVATE_KEY
if ($fromClipboard) { $env:TAURI_SIGNING_PRIVATE_KEY = "$(Get-Clipboard -Raw)".Trim() }
if ($env:TAURI_SIGNING_PRIVATE_KEY.Length -lt 100) { throw 'No signing key in TAURI_SIGNING_PRIVATE_KEY or the clipboard' }
$override = New-TemporaryFile
try {
    $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD"
    # Only releases are signed, so building from source needs no key
    '{"bundle":{"createUpdaterArtifacts":true}}' | Set-Content $override
    npx --yes '@tauri-apps/cli@2' build --bundles nsis --config $override.FullName
    if ($LASTEXITCODE) { throw 'Build failed' }
} finally {
    Remove-Item $override
    if ($fromClipboard) { $env:TAURI_SIGNING_PRIVATE_KEY = $null; Set-Clipboard ' ' }
}

$dir = 'src-tauri/target/release/bundle/nsis'
$setup = "$dir/VibeScroll_${version}_x64-setup.exe"
$json = [ordered]@{
    version   = $version
    notes     = $Notes
    pub_date  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = [ordered]@{
        'windows-x86_64' = [ordered]@{
            signature = (Get-Content "$setup.sig" -Raw).Trim()
            url       = "https://github.com/araqieln/vibescroll/releases/download/v$version/VibeScroll_${version}_x64-setup.exe"
        }
    }
} | ConvertTo-Json -Depth 5
[IO.File]::WriteAllText((Join-Path $PWD "$dir/latest.json"), $json)

"`nReady: $setup"
"Publish with:"
"  gh release create v$version `"$setup`" `"$dir/latest.json`" --title `"VibeScroll $version`" --notes-file <file>"
