@echo off
chcp 65001 >nul
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0])<24?1:0)"
if errorlevel 1 (
 echo 请安装 Node.js 24 或更高版本
 pause
 exit /b 1
)
node bridge/server.js --open
if errorlevel 1 pause
