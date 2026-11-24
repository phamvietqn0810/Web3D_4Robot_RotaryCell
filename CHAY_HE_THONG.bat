@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Digital Twin - O lap rap 4 Robot quanh mam xoay

rem === Khoi chay he thong: bat may chu tinh roi mo trinh duyet (ES Module khong chay qua file://) ===
set PORT=8080

rem Tim cong trong (8080..8089)
:findport
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  set /a PORT+=1
  if %PORT% GTR 8089 (
    echo [LOI] Cac cong 8080-8089 deu dang bi chiem. Dong bot ung dung dang dung cong roi chay lai.
    pause
    exit /b 1
  )
  goto findport
)

set URL=http://localhost:%PORT%/index.html

rem Chon may chu: Python (py / python - phai chay that, bo qua stub Microsoft Store) -> Node (tools\serve.cjs)
set SERVER=
py --version >nul 2>nul && set SERVER=py -m http.server %PORT% --bind 127.0.0.1
if not defined SERVER (
  python --version >nul 2>nul && set SERVER=python -m http.server %PORT% --bind 127.0.0.1
)
if not defined SERVER (
  where node >nul 2>nul && set SERVER=node tools\serve.cjs %PORT%
)
if not defined SERVER (
  echo [LOI] Khong tim thay Python hoac Node.js.
  echo Cai Python 3 tu https://www.python.org/downloads/ ^(tich "Add python.exe to PATH"^) roi chay lai,
  echo hoac mo thu muc nay bang VS Code va dung tien ich "Live Server".
  pause
  exit /b 1
)

echo ============================================================
echo  DIGITAL TWIN - O lap rap / kiem tra / dong goi 4 Robot
echo  Dia chi : %URL%
echo  May chu : %SERVER%
echo  Can Internet o lan dau (Three.js nap tu CDN).
echo  Dong cua so nay (hoac Ctrl+C) de tat he thong.
echo ============================================================

rem Mo trinh duyet sau 2 giay de may chu kip khoi dong
start "" cmd /c "timeout /t 2 /nobreak >nul & start "" %URL%"

%SERVER%
endlocal