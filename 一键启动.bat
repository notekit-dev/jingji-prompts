@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [提示] 未检测到 Node.js 运行环境。
  echo 请前往 https://nodejs.org/ 下载安装 Node.js 22 或 24 LTS 版本，安装完成后重新双击本文件即可启动。
  echo.
  pause
  exit /b 1
)

echo.
echo 正在启动 镜集 · 本地提示词设定工作台（关闭此窗口即停止服务）...
echo.
node "%~dp0server\index.mjs" --open
if errorlevel 1 (
  echo.
  echo [启动失败] 请确认端口 8787 未被占用，且 Node.js 版本不低于 22.13。
  pause
)
endlocal
