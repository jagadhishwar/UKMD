# USDMA Weather Portal - 24/7 Setup Guide

## Running Backend & Frontend as Windows Services

This guide shows how to run both backend and frontend continuously, even after closing the command prompt or restarting Windows.

### Option 1: PM2 (Recommended for Node.js)

#### Step 1: Install PM2 globally
```powershell
npm install -g pm2
npm install -g pm2-windows-startup
```

#### Step 2: Configure PM2 to start on Windows boot
```powershell
pm2-startup install
```

#### Step 3: Start both services
```powershell
cd C:\weather-portal
pm2 start ecosystem.config.cjs
```

#### Step 4: Save the PM2 process list
```powershell
pm2 save
```

#### Step 5: Verify services are running
```powershell
pm2 status
pm2 logs
```

### Common PM2 Commands

```powershell
# View status
pm2 status

# View logs (live)
pm2 logs

# View backend logs only
pm2 logs weather-backend

# View frontend logs only
pm2 logs weather-frontend

# Restart services
pm2 restart all
pm2 restart weather-backend
pm2 restart weather-frontend

# Stop services
pm2 stop all
pm2 stop weather-backend
pm2 stop weather-frontend

# Delete services (to reconfigure)
pm2 delete all

# View monitoring dashboard
pm2 monit
```

### Option 2: NSSM (Alternative for any Windows service)

If you prefer using NSSM (Non-Sucking Service Manager):

#### Step 1: Download NSSM
Download from: https://nssm.cc/download

Extract to `C:\nssm`

#### Step 2: Install Backend Service
```powershell
C:\nssm\nssm.exe install WeatherBackend "C:\Program Files\nodejs\node.exe" "C:\weather-portal\backend\server.js"
C:\nssm\nssm.exe set WeatherBackend AppDirectory "C:\weather-portal\backend"
C:\nssm\nssm.exe set WeatherBackend Description "USDMA Weather Portal Backend"
C:\nssm\nssm.exe start WeatherBackend
```

#### Step 3: Install Frontend Service
```powershell
C:\nssm\nssm.exe install WeatherFrontend "C:\Program Files\nodejs\npm.cmd" "run dev"
C:\nssm\nssm.exe set WeatherFrontend AppDirectory "C:\weather-portal\frontend"
C:\nssm\nssm.exe set WeatherFrontend Description "USDMA Weather Portal Frontend"
C:\nssm\nssm.exe start WeatherFrontend
```

#### Manage NSSM Services
```powershell
# Check status
sc query WeatherBackend
sc query WeatherFrontend

# Stop services
net stop WeatherBackend
net stop WeatherFrontend

# Start services
net start WeatherBackend
net start WeatherFrontend

# Remove services
C:\nssm\nssm.exe remove WeatherBackend confirm
C:\nssm\nssm.exe remove WeatherFrontend confirm
```

### Troubleshooting

**Services won't start after reboot:**
- Run `pm2 resurrect` manually once
- Check Windows Event Viewer for errors

**Port already in use:**
- Check if old node processes are running: `Get-Process node`
- Kill them: `Stop-Process -Name node -Force`

**Logs not appearing:**
- Ensure `C:\weather-portal\logs` directory exists
- Check permissions

**PM2 not found after reboot:**
- Re-run `pm2-startup install` as Administrator
- Verify PATH includes npm global directory

### Quick Start (Copy-Paste Ready)

```powershell
# Install PM2 globally (run as Administrator)
npm install -g pm2 pm2-windows-startup

# Configure Windows startup
pm2-startup install

# Navigate to project
cd C:\weather-portal

# Create logs directory
New-Item -ItemType Directory -Force -Path .\logs

# Start services
pm2 start ecosystem.config.cjs

# Save configuration
pm2 save

# Check status
pm2 status
```

### Access Your Portal

- **Backend API:** http://localhost:8001/api
- **Frontend UI:** http://localhost:5173

Both will now run 24/7 and auto-restart on failures or system reboots.
