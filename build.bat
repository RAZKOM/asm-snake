@echo off
setlocal
rem Usage: .\build.bat 01-exit            builds the exercise
rem        .\build.bat 01-exit solution   builds the solution

set "LESSON=%~1"
set "KIND=%~2"
if "%KIND%"=="" set "KIND=exercise"
cd /d "%~dp0"
if "%LESSON%"=="" goto usage
if not exist "lessons\%LESSON%\%KIND%.asm" goto usage

rem The NASM installer doesn't add itself to PATH, so check its usual folders.
set "PATH=%PATH%;%ProgramFiles%\NASM;%ProgramFiles(x86)%\NASM;%LOCALAPPDATA%\bin\NASM"
where nasm >nul 2>nul
if errorlevel 1 (
    echo NASM not found. Install it with: winget install NASM.NASM
    exit /b 1
)

rem Load the Visual Studio linker unless this prompt already has it.
if defined VCINSTALLDIR goto build
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" goto novs
set "VCVARS="
for /f "usebackq delims=" %%i in (`"%VSWHERE%" -latest -products * -find VC\Auxiliary\Build\vcvars64.bat`) do set "VCVARS=%%i"
if not defined VCVARS goto novs
call "%VCVARS%" >nul

:build
set "SUBSYSTEM=windows"
if "%LESSON:~0,2%"=="00" set "SUBSYSTEM=console"
if "%LESSON:~0,2%"=="01" set "SUBSYSTEM=console"
if not exist bin mkdir bin
set "OUT=bin\%LESSON%-%KIND%"
nasm -f win64 -I inc/ "lessons\%LESSON%\%KIND%.asm" -o "%OUT%.obj"
if errorlevel 1 exit /b 1
link /nologo /entry:start /subsystem:%SUBSYSTEM% "/out:%OUT%.exe" "%OUT%.obj" kernel32.lib user32.lib gdi32.lib
if errorlevel 1 exit /b 1
echo Built %OUT%.exe
exit /b 0

:novs
echo Visual Studio's C++ tools not found. In the Visual Studio Installer,
echo add the "Desktop development with C++" workload.
exit /b 1

:usage
echo Usage: .\build.bat LESSON [exercise^|solution]
echo Lessons:
dir /b lessons
exit /b 1
