# Launch the release itself, inspect only its window, then request a normal close.
param(
    [string]$PortableRoot = (Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) '弦境便携版'),
    [string]$ProfileDir,
    [switch]$Bundled
)
$ErrorActionPreference = 'Stop'
$PortableRoot = (Resolve-Path -LiteralPath $PortableRoot).Path
$target = Join-Path $PortableRoot '启动弦境.exe'
$runtime = Join-Path $PortableRoot 'FretFlow\WebView2'
if (!(Test-Path -LiteralPath $target -PathType Leaf)) { throw "Missing $target" }
if (!$ProfileDir) {
    $base = if ($env:FRETFLOW_WORK) { $env:FRETFLOW_WORK } else { 'D:\ai_work_space\fretflow_work' }
    $ProfileDir = Join-Path $base ('release-view-' + [Guid]::NewGuid().ToString('N'))
}
$oldProfile = $env:WEBVIEW2_USER_DATA_FOLDER
$oldRuntime = $env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
try {
    $env:WEBVIEW2_USER_DATA_FOLDER = [IO.Path]::GetFullPath($ProfileDir)
    if ($Bundled) { $env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER = $runtime }
    # Use an unrelated working directory to check shortcut/portable resolution.
    $own = Start-Process -FilePath $target -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
    $handle = $own.Handle
} finally {
    $env:WEBVIEW2_USER_DATA_FOLDER = $oldProfile
    $env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER = $oldRuntime
}
$until = (Get-Date).AddSeconds(30)
try {
    $texts = @()
    do {
        Start-Sleep -Milliseconds 250
        $own.Refresh()
        if ($own.HasExited) { throw "Exited during startup with code $($own.ExitCode)" }
        if ($own.MainWindowHandle -eq 0) { continue }
        $window = [System.Windows.Automation.AutomationElement]::FromHandle($own.MainWindowHandle)
        $all = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
        $texts = @($all | ForEach-Object { $_.Current.Name } | Where-Object { $_ -and $_.Length -le 70 })
        $ready = ($texts -contains '我不难过') -and ($texts -contains '模拟木吉他指板') -and ($texts -contains '六线谱') -and ($texts -contains '导入扒谱')
    } until ($ready -or (Get-Date) -gt $until)
    if (!$ready) { throw "Practice screen unavailable. Controls = $($texts -join ' / ')" }
    $view = Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe' AND ParentProcessId = $($own.Id)" | Select-Object -First 1
    if (!$view -or !$own.Responding -or $own.Path -ne $target) { throw 'The portable application did not start correctly.' }
    $isLocal = $view.ExecutablePath -eq (Join-Path $runtime 'msedgewebview2.exe')
    if ($Bundled -and !$isLocal) { throw 'The browser was not loaded from the extracted folder.' }
    $info = [ordered]@{
        Application = $own.ProcessName
        Title = $own.MainWindowTitle
        Version = $own.FileVersion
        BundledRuntime = $isLocal
        RuntimeVersion = [Diagnostics.FileVersionInfo]::GetVersionInfo($view.ExecutablePath).ProductVersion
        Controls = $texts.Count
        Verified = @('我不难过','模拟木吉他指板','六线谱','导入扒谱')
    }
} finally {
    $own.Refresh()
    if (!$own.HasExited -and $own.MainWindowHandle -ne 0) {
        [void]$own.CloseMainWindow()
        if (!$own.WaitForExit(9000)) { throw 'The application did not respond to a normal close request.' }
    }
}
if (!$own.HasExited -or $own.ExitCode -ne 0) { throw "Unexpected exit: $($own.ExitCode)" }
$info.ExitCode = $own.ExitCode
$info | ConvertTo-Json -Depth 4
