@echo off
REM View PM2 logs for all services

echo.
echo ============================================
echo PM2 Service Logs
echo ============================================
echo.

pm2 logs --lines 50

pause
