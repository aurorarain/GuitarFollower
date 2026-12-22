param(
    [switch]$QA,
    [string]$PortableRoot = (Join-Path (Split-Path $PSScriptRoot -Parent) '弦境便携版')
)
$ErrorActionPreference = 'Stop'
$PortableRoot = (Resolve-Path -LiteralPath $PortableRoot).Path
$app = Join-Path $PortableRoot 'FretFlow'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$opt = @(
    '/nologo', '/utf8output', '/codepage:65001', '/target:winexe', '/platform:x64', '/optimize+',
    '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll', '/r:System.Web.Extensions.dll',
    '/r:System.IO.Compression.dll', '/r:System.IO.Compression.FileSystem.dll', '/r:System.Net.Http.dll', '/r:System.Security.dll',
    "/r:$app\Microsoft.Web.WebView2.Core.dll", "/r:$app\Microsoft.Web.WebView2.WinForms.dll",
    "/win32icon:$PSScriptRoot\desktop\mark.ico", "/win32manifest:$PSScriptRoot\desktop\app.manifest"
)
$program = '启动弦境.exe'
if ($QA) { $opt += '/define:QA'; $program = 'StudioQA.exe' }
& $compiler @opt "/out:$PortableRoot\$program" "$PSScriptRoot\desktop\Launch.cs" "$PSScriptRoot\desktop\Studio.cs" "$PSScriptRoot\desktop\Updater.cs" "$PSScriptRoot\desktop\Shell.cs"
if ($LASTEXITCODE) { throw 'Desktop build failed.' }
