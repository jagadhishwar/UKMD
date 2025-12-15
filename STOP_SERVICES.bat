@echo off
REM Stop all PM2 services

echo.
echo Stopping PM2 services...
pm2 stop all

echo.
echo Stopping PM2 daemon...
pm2 kill

echo.
echo All services stopped.
pause
