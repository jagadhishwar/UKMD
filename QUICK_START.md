# 🚀 Quick Start Guide - USDMA Weather Portal

## ✅ Everything is Ready!

All 6 professional report pages are complete and connected. Follow these steps to test:

---

## Step 1: Start Backend Server

Open PowerShell in the backend folder:

```powershell
cd c:\weather-portal\backend
npm start
```

You should see:
```
Backend running on port 8001
✅ Rainfall routes registered
```

**Leave this terminal running!**

---

## Step 2: Start Frontend Dev Server

Open a **NEW** PowerShell window in the frontend folder:

```powershell
cd c:\weather-portal\frontend
npm run dev
```

You should see:
```
VITE v... ready in ...ms
Local:   http://localhost:5173/
```

---

## Step 3: Open the Portal

1. Open your browser
2. Go to: **http://localhost:5173**
3. You'll see the main dashboard with all report buttons

---

## Step 4: Test Each Report Page

Click any button to open a new window:

### 📊 Daily Closing of Rainfall Data
- Select filters: Equipment, District, Station, Date
- Click "Apply Filters"
- See dashboard cards, map, and chart
- Click "Download CSV" (password: `admin123`)

### ⏱️ 15-Min Data for Station
- Select a station from dropdown
- Choose date range (defaults to last 24 hours)
- Click "Apply Filters"
- See sortable table with temperature, humidity, wind data
- Download CSV

### ⏰ 3-Hourly Data Comparison
- Select Equipment/District/Date
- Click "Apply Filters"
- See 8 time intervals (00-03, 03-06, etc.)
- View comparison chart for top 10 stations
- Download CSV

### 📅 Monthly Crosstab
- Select Equipment/District/Month/Year
- Click "Apply Filters"
- See station vs date matrix
- View monthly trend chart
- Download CSV

### 📊 Rainfall Statistics
- Choose aggregation level (State/Division/District)
- Select date range
- Click "Apply Filters"
- See breakdown by selected level
- Download CSV

### 🏆 Top 10 Stations
- Select Equipment/District/Date
- Click "Apply Filters"
- See ranked list with rainfall, temp, humidity
- View numbered map markers (1-10)
- Download CSV

---

## 🔐 CSV Download Password

When prompted for password, enter: **`admin123`**

To change the password:
1. Edit `backend\.env` file
2. Change `CSV_PASSWORD=admin123` to your password
3. Restart backend server

---

## ✅ Verification Checklist

- [ ] Backend running on port 8001
- [ ] Frontend running on port 5173
- [ ] Main dashboard loads successfully
- [ ] All 6 report buttons work
- [ ] Filters load station data
- [ ] Maps show markers
- [ ] Charts render correctly
- [ ] CSV downloads work with password
- [ ] USDMA header appears on all pages

---

## 🎨 Page Features

Every page includes:
- ✅ USDMA Government branding header
- ✅ Logo placeholder (top left)
- ✅ Equipment → District → Station filters
- ✅ Date selection (where applicable)
- ✅ Interactive Leaflet maps
- ✅ Chart.js visualizations
- ✅ Sortable tables
- ✅ Password-protected CSV downloads
- ✅ Responsive design
- ✅ Professional blue gradient styling

---

## 🔧 Troubleshooting

### Backend Issues
**Problem:** Backend won't start
**Solution:** 
```powershell
cd c:\weather-portal\backend
npm install
npm start
```

**Problem:** Database connection error
**Solution:** Check `.env` file MySQL credentials

### Frontend Issues
**Problem:** Frontend won't start
**Solution:**
```powershell
cd c:\weather-portal\frontend
npm install
npm run dev
```

**Problem:** Stations not loading
**Solution:** Ensure backend is running first

### CSV Download Issues
**Problem:** "Invalid password" error
**Solution:** Use password `admin123` or check `.env` file

**Problem:** CSV is empty
**Solution:** Ensure you've applied filters and data exists for selected date range

---

## 📊 API Endpoints Reference

All endpoints accept query parameters for filtering:

| Feature | Endpoint | Parameters |
|---------|----------|------------|
| Daily Closing | `/api/rainfall/daily-closing` | equipment, district, station, date |
| 15-Min Data | `/api/rainfall/fifteen-min` | station, startDate, endDate |
| 3-Hourly | `/api/rainfall/three-hourly` | equipment, district, date |
| Monthly Crosstab | `/api/rainfall/monthly-crosstab` | equipment, district, month, year |
| Statistics | `/api/rainfall/stats` | level, division, district, startDate, endDate |
| Top 10 | `/api/rainfall/top10` | equipment, district, date |

**CSV Export:** Add `password` parameter to any export endpoint

Example:
```
http://localhost:8001/api/rainfall/export-daily?date=2025-10-27&password=admin123
```

---

## 🎯 What's Different from Before?

### ✅ NEW PAGES ADDED:
1. **Daily Closing** - Was partially done, now fully functional
2. **15-Min Data** - Completely new, fully working
3. **3-Hourly** - Completely new, fully working
4. **Monthly Crosstab** - Completely new, fully working
5. **Statistics** - Completely new, fully working
6. **Top 10** - Completely new, fully working

### ✅ BACKEND IMPROVEMENTS:
- All 12 API endpoints implemented
- Password-protected CSV exports
- Dynamic column detection for rainfall data
- Proper error handling
- Query optimization (limits to top 50 stations where needed)

### ✅ FRONTEND IMPROVEMENTS:
- Consistent USDMA branding across all pages
- Professional gradient designs
- Interactive maps with station markers
- Chart.js visualizations
- Sortable tables
- Cascading filters (Equipment → District → Station)
- Date pickers with sensible defaults
- Responsive layouts

---

## 🎉 You're All Set!

Your **Uttarakhand State Disaster Management Authority Weather Portal** is now complete with industry-level professional features!

**Test it now:**
1. Start backend: `cd backend && npm start`
2. Start frontend: `cd frontend && npm run dev`
3. Open: http://localhost:5173
4. Click any report button!

Enjoy your new professional weather monitoring system! 🌦️📊🗺️
