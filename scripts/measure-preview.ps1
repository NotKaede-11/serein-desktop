param([switch]$Control, [switch]$Smoke)
$ErrorActionPreference = "Stop"
if($Smoke -and $Control){ throw 'Smoke requires the new release' }
$projectRoot = Split-Path -Parent $PSScriptRoot
$exe = if ($Control) { 'artifacts\baseline-fac0ad8\Serein.exe' } else { 'artifacts\Serein-0.2.0-Windows-x64-Portable\Serein.exe' }
$binary = Get-Item -LiteralPath (Join-Path $projectRoot $exe)
if ((Get-Process Serein -ErrorAction SilentlyContinue)) { throw 'Close Serein first.' }
$config = Join-Path $env:APPDATA 'io.serein.desktop'
$settings = Join-Path $config 'settings.json'
$grant = Join-Path $config 'approved-folder.json'
foreach($name in @($settings,$grant,"$env:APPDATA\io.writ.desktop\settings.json","$env:APPDATA\io.hushnote.desktop\settings.json")){
    if(Test-Path -LiteralPath $name){throw 'Use a fresh test profile. Existing settings will not be changed.'}
}
# Record visible terminal windows, including ones too brief for process polling.
# Keep the callback on the installing thread and pump events during launch.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class SereinLaunchWatch {
    private delegate void Callback(IntPtr hook, uint evt, IntPtr hwnd, int obj, int child, uint thread, uint time);
    [DllImport("user32.dll")] private static extern IntPtr SetWinEventHook(uint first, uint last, IntPtr module, Callback cb, uint pid, uint thread, uint flags);
    [DllImport("user32.dll")] public static extern bool UnhookWinEvent(IntPtr hook);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, StringBuilder name, int size);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    private static readonly Callback handler = Shown;
    public static int Terminals, AppWindows;
    public static uint AppPid;
    public static IntPtr Start() { return SetWinEventHook(0x8002, 0x8002, IntPtr.Zero, handler, 0, 0, 0); }
    private static void Shown(IntPtr hook, uint evt, IntPtr hwnd, int obj, int child, uint thread, uint time) {
        if (obj != 0 || child != 0) return;
        uint pid;
        GetWindowThreadProcessId(hwnd, out pid);
        if (pid == AppPid) AppWindows++;
        var name = new StringBuilder(128);
        GetClassName(hwnd, name, name.Capacity);
        if (name.ToString()=="ConsoleWindowClass" || name.ToString()=="CASCADIA_HOSTING_WINDOW_CLASS") Terminals++;
    }
}
'@
$snippetDir = Join-Path $config 'snippets'
if ($Smoke -and (Test-Path -LiteralPath $snippetDir) -and (Get-ChildItem -Force -LiteralPath $snippetDir)) {
    throw 'Smoke requires an empty snippets directory.'
}
$base = (New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ("serein-test-"+[guid]::NewGuid().ToString('N')))).FullName
$env:TEMP=$env:TMP=$base
$env:WEBVIEW2_USER_DATA_FOLDER=Join-Path $base 'WebView'
$source=New-Item -ItemType Directory -Path (Join-Path $base 'fixture')
New-Item -ItemType Directory -Path "$source\Notes","$source\Bulk","$source\Daily","$source\Attachments" | Out-Null
[IO.File]::WriteAllText("$source\Notes\Welcome.md", "# Welcome to the synthetic vault" + [Environment]::NewLine + "[[Note-1]]")
[IO.File]::WriteAllText("$source\Daily\2026-08-23.md", "# Sunday")
foreach($i in 1..998){[IO.File]::WriteAllText("$source\Bulk\Note-$i.md","# Synthetic $i" + [char]10 + [char]10 + "needle-$i #bulk" + [char]10)}
$vault = Join-Path $base 'serein-synthetic-vaults\copy'
if($Smoke){ $vault=Join-Path $base 'unmarked-copy';$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=0' }
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $vault) | Out-Null
Copy-Item -LiteralPath $source.FullName -Destination $vault -Recurse
if(!$Smoke){ [IO.File]::WriteAllText("$vault\.serein-synthetic-vault","serein synthetic vault v1") }
$root="\\?\$vault"
[IO.Directory]::CreateDirectory($config) | Out-Null
function Write-FixtureJson($path,$object){
    $json=$object | ConvertTo-Json -Depth 6 -Compress
    $writer=[IO.File]::Open($path,'CreateNew','Write','None')
    try { $writer.Write([Text.Encoding]::UTF8.GetBytes($json)) } finally { $writer.Dispose() }
}
$profile=@{version=2;appearance=@{};editor=@{};workspace=@{};navigation=@{};advanced=@{};startup=@{behavior='last-session';lastVaultRoot=$root}}
$note=Join-Path $vault 'Notes\Welcome.md'
$originalHash=(Get-FileHash -LiteralPath "$source\Notes\Welcome.md").Hash
$originalWrite=(Get-Item -LiteralPath $note).LastWriteTimeUtc
function Assert-Untouched {
    $same=((Get-FileHash -LiteralPath $note).Hash -eq $originalHash)
    $untouched=((Get-Item -LiteralPath $note).LastWriteTimeUtc -eq $originalWrite)
    "CRLF identical=$same LastWriteUnchanged=$untouched"
    if(!$Control -and (!$same -or !$untouched)){throw 'Untouched CRLF fixture rewritten'}
}
$snippetName=(Split-Path -Leaf $base)+'.css'
$snippet=Join-Path $snippetDir $snippetName
$hook=[IntPtr]::Zero
$proc=$null
try{
    if($Smoke){
        [IO.Directory]::CreateDirectory($snippetDir) | Out-Null
        $profile.advanced.enabledSnippets=@($snippetName)
        $writer=[IO.File]::Open($snippet,'CreateNew','Write','None')
        try { $writer.Write([Text.Encoding]::UTF8.GetBytes('.app-shell { --serein-smoke: first; }')) } finally { $writer.Dispose() }
    }
    Write-FixtureJson $settings $profile
    if($Smoke){ Write-FixtureJson $grant @{root=$root;local=$true} }
    $hook=[SereinLaunchWatch]::Start()
    if($hook -eq [IntPtr]::Zero){throw 'Window monitoring unavailable'}
    $timer=[Diagnostics.Stopwatch]::StartNew()
    $proc=Start-Process -PassThru -FilePath $binary.FullName -WindowStyle Normal
    [SereinLaunchWatch]::AppPid=$proc.Id
    $db=Join-Path $vault '.serein\index.db'
    while(!$proc.HasExited -and $timer.ElapsedMilliseconds -lt 45000){
        [Windows.Forms.Application]::DoEvents()
        $proc.Refresh()
        if(!$windowTime -and $proc.MainWindowHandle -ne 0){$windowTime=$timer.ElapsedMilliseconds}
        if((Test-Path -LiteralPath $db) -and (Get-Item -LiteralPath $db).Length -gt 65536){$dbTime=$timer.ElapsedMilliseconds;break}
        Start-Sleep -Milliseconds 25
    }
    $idle=[Diagnostics.Stopwatch]::StartNew()
    while($idle.ElapsedMilliseconds -lt 4000){
        [Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 25
    }
    "Window show events for app=$([SereinLaunchWatch]::AppWindows) Terminal windows=$([SereinLaunchWatch]::Terminals)"
    if(!$Control -and (![SereinLaunchWatch]::AppWindows -or [SereinLaunchWatch]::Terminals)){throw 'Unexpected launch windows'}
    Assert-Untouched
    $proc.Refresh()
    $views=@(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -like "*$base*" })
    [pscustomobject]@{Binary=$binary.Name; SHA256=(Get-FileHash -LiteralPath $binary.FullName).Hash;Bytes=$binary.Length;Fixture=$base;WindowMs=$windowTime;DatabaseMs=$dbTime;HostMiB=[math]::Round($proc.WorkingSet64/1MB,1);WebViewMiB=[math]::Round(($views|Measure-Object WorkingSetSize -Sum).Sum/1MB,1);WebViews=$views.Count} | Format-List
    if(!$dbTime){throw 'Index did not grow'}
    node -e "const d=new(require('node:sqlite').DatabaseSync)(process.argv[1],{readOnly:true});const count=d.prepare('SELECT COUNT(*) AS n FROM note_index_state').get().n;console.log({count});if(count!==1000)process.exitCode=1;d.close()" $db
    if($LASTEXITCODE){throw 'Unexpected indexed note count'}
    if($Smoke){
        node (Join-Path $PSScriptRoot 'smoke-webview.mjs') $base $snippetName
        if($LASTEXITCODE){throw 'Smoke failed'}
    }
} finally {
    if($hook -ne [IntPtr]::Zero){$null=[SereinLaunchWatch]::UnhookWinEvent($hook)}
    if($proc -and !$proc.HasExited){$null=$proc.CloseMainWindow();$null=$proc.WaitForExit(10000)}
    if(!$proc -or $proc.HasExited){
        if((Test-Path -LiteralPath $settings) -and (Get-Content -Raw -LiteralPath $settings | ConvertFrom-Json).startup.lastVaultRoot -eq $root){
            Move-Item -LiteralPath $settings -Destination (Join-Path $base 'settings.json')
        }
        if($Smoke -and (Test-Path -LiteralPath $snippet)){
            Move-Item -LiteralPath $snippet -Destination (Join-Path $base $snippetName)
        }
        if($Smoke -and (Test-Path -LiteralPath $grant) -and (Get-Content -Raw -LiteralPath $grant | ConvertFrom-Json).root -eq $root){
            Move-Item -LiteralPath $grant -Destination (Join-Path $base 'approved-folder.json')
        }
    }
    $exitTimer=[Diagnostics.Stopwatch]::StartNew()
    do {
        Start-Sleep -Milliseconds 500
        $left=@(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -like "*$base*" })
    } while($left.Count -and $exitTimer.ElapsedMilliseconds -lt 15000)
    if($proc){
        "Closed=$($proc.HasExited) ExitCode=$($proc.ExitCode) Remaining WebViews=$($left.Count)"
        if(!$proc.HasExited -or $left.Count){throw 'Application processes remain'}
        if($proc.ExitCode -ne 0){throw 'Nonzero exit code'}
        if(!$Smoke){Assert-Untouched}
    }
}
