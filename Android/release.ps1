$ErrorActionPreference = 'Stop'
$env:GIT_TERMINAL_PROMPT = '0'; $env:GCM_INTERACTIVE = 'never'
$repo = 'aurorarain/GuitarFollower'
$tag = 'android-lite-2.1.0'
$zip = 'D:\TestForAI\作品\002-弦境\FretFlow-2.1.0-Android-Lite.zip'
$name = 'FretFlow-2.1.0-Android-Lite.zip'
$cred = "protocol=https`nhost=github.com`n`n" | git credential fill
$token = ($cred | Where-Object { $_ -like 'password=*' }) -replace '^password=', ''
if (-not $token) { throw 'No stored GitHub credential' }
$cfg = Join-Path $env:TEMP ('gh-' + [guid]::NewGuid().ToString('N') + '.cfg')
try {
  Set-Content -Path $cfg -Value "header = `"Authorization: Bearer $token`"" -Encoding ASCII
  $token = $null
  $api = "https://api.github.com/repos/$repo"
  $o = Join-Path $env:TEMP 'rel-get.json'
  curl.exe -sS --http1.1 -K $cfg -H 'Accept: application/vnd.github+json' -o $o "$api/releases/tags/$tag"
  $release = [IO.File]::ReadAllText($o, [Text.Encoding]::UTF8) | ConvertFrom-Json
  if (-not $release.id) {
    $notes = [IO.File]::ReadAllText('D:\ai_work_space\fretflow_android\安装说明.txt', [Text.Encoding]::UTF8).Trim()
    $body = @{ tag_name = $tag; target_commitish = 'main'; name = '弦境 FretFlow 2.1.0 · 安卓精简版'; prerelease = $true; make_latest = 'false'
      body = "下载 $name，解压后把 APK 传到手机安装。`n`n" + $notes } | ConvertTo-Json
    $bf = Join-Path $env:TEMP 'rel-body.json'
    [IO.File]::WriteAllText($bf, $body, (New-Object Text.UTF8Encoding $false))
    $release = curl.exe -sS --http1.1 --fail-with-body -X POST -K $cfg -H 'Accept: application/vnd.github+json' -H 'Content-Type: application/json; charset=utf-8' --data-binary "@$bf" "$api/releases" | ConvertFrom-Json
    Remove-Item $bf
    "release created: $($release.id) $($release.html_url)"
  } else { "release exists: $($release.id)" }
  $upload = $release.upload_url -replace '\{.*$', ''
  $old = $release.assets | Where-Object { $_.name -eq $name }
  if ($old) { curl.exe -sS --http1.1 -X DELETE -K $cfg "$api/releases/assets/$($old.id)" | Out-Null }
  curl.exe -sS --http1.1 --fail-with-body -X POST "${upload}?name=$name" -K $cfg -H 'Expect:' -H 'Content-Type: application/zip' -H 'Accept: application/vnd.github+json' --data-binary "@$zip" --max-time 900 -o $o -w "upload http %{http_code}, %{size_upload} bytes`n"
  $asset = [IO.File]::ReadAllText($o, [Text.Encoding]::UTF8) | ConvertFrom-Json
  "asset $($asset.name) $($asset.size) $($asset.state) digest=$($asset.digest)"
  curl.exe -sS --http1.1 -K $cfg -H 'Accept: application/vnd.github+json' -o $o "$api/releases/latest"
  "latest is still: " + ([IO.File]::ReadAllText($o, [Text.Encoding]::UTF8) | ConvertFrom-Json).tag_name
} finally { Remove-Item $cfg -ErrorAction SilentlyContinue; Remove-Item (Join-Path $env:TEMP 'rel-get.json') -ErrorAction SilentlyContinue }
