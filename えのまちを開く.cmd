@echo off
setlocal
cd /d "%~dp0"
set "TOWN_NODE="
for %%N in (node.exe) do if not "%%~$PATH:N"=="" set "TOWN_NODE=%%~$PATH:N"
if not defined TOWN_NODE if exist "%ProgramFiles%\nodejs\node.exe" set "TOWN_NODE=%ProgramFiles%\nodejs\node.exe"
if not defined TOWN_NODE for /d %%D in ("%LOCALAPPDATA%\Programs\RemotionTools\node-v*-win-x64") do if exist "%%~fD\node.exe" set "TOWN_NODE=%%~fD\node.exe"
if not defined TOWN_NODE (
  echo Node.js could not be found. Install Node.js or restore the local runtime.
  pause
  exit /b 1
)
"%TOWN_NODE%" "%~dp0serve.cjs" --open
if errorlevel 1 (
  pause
  exit /b 1
)
