@echo off
REM USDMA Weather Portal - 24/7 Startup Script

echo.
echo ============================================
echo USDMA Weather Portal - PM2 Startup
echo ============================================
echo.

REM Navigate to project directory
cd /d C:\weather-portal

REM Start PM2 with ecosystem config
echo Starting services...
pm2 start ecosystem.config.cjs

REM Wait for services to start
timeout /t 3 /nobreak >nul

REM Save PM2 configuration
echo Saving PM2 configuration...
pm2 save

REM Show status
echo.
echo ============================================
echo Service Status:
echo ============================================
pm2 status

echo.
echo ============================================
echo Setup Complete!
echo Services are now running 24/7
echo
echo Access URLs:
echo - Frontend: http://localhost:5173
echo - Backend API: http://localhost:8001/api
echo ============================================
echo.

pause
