@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Blinkpress - camera studio
pushd "%~dp0" || goto :extract
if not exist "package-lock.json" goto :extract
if not exist "quick-setup.cjs" goto :extract
if not exist "server.cjs" goto :extract

echo Blinkpress ^| Camera studio
echo Keep this window open during your session. Press Ctrl+C to quit.
echo Setup checks the software and lists cameras. It does not start capture.
echo.
if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" goto :x64
if /i "%PROCESSOR_ARCHITEW6432%"=="AMD64" goto :x64
echo This launcher requires Windows on an Intel or AMD 64-bit computer.
goto :failed

:x64
rem Environment changes live only in this command window and its children.
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_EXTRA_CA_CERTS="
set "NODE_TLS_REJECT_UNAUTHORIZED="
set "NODE_USE_SYSTEM_CA=1"
set "NODE_USE_ENV_PROXY=1"
set "SMARTSPECTRA_CAPI_PATH="
set "ComSpec=%SystemRoot%\System32\cmd.exe"
set "PATH=%SystemRoot%\System32;%SystemRoot%;%SystemRoot%\System32\WindowsPowerShell\v1.0"
set "PSModulePath=%SystemRoot%\System32\WindowsPowerShell\v1.0\Modules"
set "BP_PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "BP_INSTALL=%ProgramFiles%\nodejs"
if defined ProgramW6432 set "BP_INSTALL=%ProgramW6432%\nodejs"
set "BP_BUNDLE=node-v24.24.0-win-x64"
set "BP_ZIP_SHA=97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc"
set "BP_EXE_SHA=48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e"
set "BP_CACHE=%LOCALAPPDATA%\Blinkpress"

echo [1/4] Checking for Node.js 24 x64 and npm...
setlocal
set "SMARTSPECTRA_API_KEY="
if not exist "%BP_INSTALL%\node.exe" goto :portable
if not exist "%BP_INSTALL%\node_modules\npm\bin\npm-cli.js" goto :portable
"%BP_INSTALL%\node.exe" -e "process.exit(process.arch==='x64' && process.versions.node.startsWith('24.') ? 0 : 1)" >nul 2>nul
if errorlevel 1 goto :portable
endlocal
set "BP_NODE=%BP_INSTALL%"
goto :setup

:portable
if not defined LOCALAPPDATA goto :failed
if not exist "%BP_PS%" goto :failed
echo Preparing a private Node.js copy in your local Blinkpress folder...
rem Pinned checksums from https://nodejs.org/en/blog/release/v24.24.0
rem Use built-in Windows commands. No elevation or script policy changes.
"%BP_PS%" -NoLogo -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference='Stop';" ^
  "$root=$env:BP_CACHE; $name=$env:BP_BUNDLE; $dest=[IO.Path]::Combine($root,$name);" ^
  "$exe=[IO.Path]::Combine($dest,'node.exe'); $npm=[IO.Path]::Combine($dest,'node_modules\npm\bin\npm-cli.js');" ^
  "if (-not [IO.Directory]::Exists($dest)) {" ^
  "  $temp=[IO.Path]::Combine($root,[IO.Path]::GetRandomFileName());" ^
  "  [void][IO.Directory]::CreateDirectory($temp);" ^
  "  try {" ^
  "    $zip=[IO.Path]::Combine($temp,'node.zip');" ^
  "    [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;" ^
  "    Write-Host 'Downloading the official Node.js Windows archive from nodejs.org...';" ^
  "    $wc=New-Object Net.WebClient;" ^
  "    try { $wc.DownloadFile(('https://nodejs.org/dist/v24.24.0/'+$name+'.zip'),$zip) } finally { $wc.Dispose() };" ^
  "    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $env:BP_ZIP_SHA) { throw 'Node.js archive checksum mismatch.' };" ^
  "    Add-Type -AssemblyName System.IO.Compression.FileSystem;" ^
  "    [IO.Compression.ZipFile]::ExtractToDirectory($zip,$temp);" ^
  "    [IO.Directory]::Move([IO.Path]::Combine($temp,$name),$dest);" ^
  "  } finally { [IO.Directory]::Delete($temp,$true) }" ^
  "};" ^
  "if (-not [IO.File]::Exists($npm) -or (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -ne $env:BP_EXE_SHA) { throw 'Private Node.js copy is damaged. Rename its folder in LocalAppData\Blinkpress and retry.' }"
if errorlevel 1 goto :failed
endlocal
set "BP_NODE=%BP_CACHE%\%BP_BUNDLE%"

:setup
set "PATH=%BP_NODE%;%PATH%"
setlocal
set "SMARTSPECTRA_API_KEY="
"%BP_NODE%\node.exe" quick-setup.cjs
if errorlevel 1 goto :failed
endlocal
if defined BLINKPRESS_SETUP_ONLY goto :done
"%BP_NODE%\node.exe" server.cjs --open --quick
if errorlevel 1 goto :failed
:done
popd
exit /b 0

:extract
echo Extract the entire ZIP to a writable folder, then open Start.cmd there.
:failed
echo Setup stopped. Check the error above, internet access and free disk space.
echo No administrator privileges are required by this launcher.
pause
exit /b 1
