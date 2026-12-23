# Upload the Android Lite ZIP into the release of the same version (tag v<version>),
# next to the Windows ZIP. One GitHub release per version, one local folder per version.
param([string]$Version = '2.2.0')
$ErrorActionPreference = 'Stop'
$env:GIT_TERMINAL_PROMPT = '0'; $env:GCM_INTERACTIVE = 'never'
$repo = 'aurorarain/GuitarFollower'
$tag = "v$Version"
$name = "FretFlow-$Version-Android-Lite.zip"
$zip = "D:\TestForAI\作品\002-弦境\发布\$Version\$name"
if (-not (Test-Path -LiteralPath $zip)) { throw "Missing $zip" }
$cred = "protocol=https`nhost=github.com`n`n" | git credential fill
$token = ($cred | Where-Object { $_ -like 'password=*' }) -replace '^password=', ''
if (-not $token) { throw 'No stored GitHub credential' }
$cfg = Join-Path $env:TEMP ('gh-' + [guid]::NewGuid().ToString('N') + '.cfg')
$o = Join-Path $env:TEMP ('rel-' + [guid]::NewGuid().ToString('N') + '.json')
try {
  Set-Content -Path $cfg -Value "header = `"Authorization: Bearer $token`"" -Encoding ASCII
  $token = $null
  $api = "https://api.github.com/repos/$repo"
  curl.exe -sS --http1.1 -K $cfg -H 'Accept: application/vnd.github+json' -o $o "$api/releases/tags/$tag"
  $release = [IO.File]::ReadAllText($o, [Text.Encoding]::UTF8) | ConvertFrom-Json
  # The Windows release (portable.py + its upload) creates v<version>; Android only joins it.
  if (-not $release.id) { throw "Release $tag does not exist yet. Publish the Windows version first." }
  $upload = $release.upload_url -replace '\{.*$', ''
  $old = $release.assets | Where-Object { $_.name -eq $name }
  if ($old) { curl.exe -sS --http1.1 -X DELETE -K $cfg "$api/releases/assets/$($old.id)" | Out-Null }
  curl.exe -sS --http1.1 --fail-with-body -X POST "${upload}?name=$name" -K $cfg -H 'Expect:' -H 'Content-Type: application/zip' -H 'Accept: application/vnd.github+json' --data-binary "@$zip" --max-time 900 -o $o -w "upload http %{http_code}, %{size_upload} bytes`n"
  $asset = [IO.File]::ReadAllText($o, [Text.Encoding]::UTF8) | ConvertFrom-Json
  "asset $($asset.name) $($asset.size) $($asset.state) digest=$($asset.digest)"
  'local  sha256:' + (Get-FileHash -LiteralPath $zip).Hash.ToLower()
  "Add the Android section and its row in the download table to the $tag release notes."
} finally { Remove-Item $cfg, $o -ErrorAction SilentlyContinue }