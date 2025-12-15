# 📊 Dashboard Quick Start Guide

## How to Use the Redesigned Dashboard

### 🚀 Accessing the Dashboard
Open in browser: `http://localhost:5173/fifteen-min-dashboard.html`

---

## 📱 Main Features

### 1️⃣ Health Overview (Top Section)
Four large cards showing station status at a glance:

```
✅ Operational    ⚠️ Warning    🚨 Critical    📡 Reporting
     120            20            10             140
   80.0% of total  13.3% of total  6.7% of total  93.3% of total
```

**💡 Tip:** Click any card to filter the table by that status!

---

### 2️⃣ Controls Bar
Located at the top of the dashboard:

| Control | Options | Purpose |
|---------|---------|---------|
| **Time Window** | 15min / 30min / 1hr / 2hr / 6hr | Select data range |
| **Filter Status** | All / Good / Warning / Critical | Filter by health |
| **Search** | Text input | Search stations/districts |
| **Auto Refresh** | Checkbox | Enable auto-reload |
| **Interval** | 30s / 60s / 2min | Refresh frequency |
| **Export CSV** | Button | Download CSV file |
| **Export Excel** | Button | Download Excel (future) |

---

### 3️⃣ Summary Metrics
Six key performance indicators:

- **Total Stations**: All monitored stations
- **Total Rainfall**: Sum in time window (mm)
- **Max Rainfall**: Highest station + name
- **Avg per Active**: Average rainfall per active station
- **Rainfall Stations**: Count with rainfall > 0
- **Median Freshness**: Data age (hours)

---

### 4️⃣ Charts

#### 📈 Rainfall Comparison (Left)
- Bar chart showing **Top 10 stations** by rainfall
- Blue bars with rainfall amounts
- Hover to see exact values

#### 📊 Status Distribution (Right)
- Doughnut chart showing station health breakdown
- Green = Operational
- Orange = Warning  
- Red = Critical
- Shows count and percentage

---

### 5️⃣ Geographic Map
Interactive Leaflet map with color-coded markers:

- 🟢 **Green** = Good/Operational (fresh data, no alerts)
- 🟠 **Orange** = Warning (stale data or minor alerts)
- 🔴 **Red** = Critical (offline or major alerts)

**Actions:**
- Click marker → Opens station detail page
- Hover → Shows popup with station info

---

### 6️⃣ Station Details Table
Comprehensive 12-column table:

| Column | Description |
|--------|-------------|
| Status | Color-coded badge (Good/Warning/Critical) |
| Station Name | Full station name (bold) |
| District | Geographic location |
| Type | ARG/AWS/etc. |
| Latest Reading | Timestamp of last data |
| Latest Rain | Most recent rainfall (mm) |
| **Sum (Window)** | **Total in time window** (bold) |
| Battery (V) | Current battery voltage |
| Temp (°C) | Temperature reading |
| Humidity (%) | Humidity reading |
| **Freshness** | Time since last data |
| Alerts | Color-coded alert chips |

**Actions:**
- Click any row → Opens detailed station view
- Scroll table → Sticky header stays visible

---

## 🎯 Common Tasks

### Task 1: Check Overall System Health
1. Look at **Health Overview** cards
2. If Critical > 10%, investigate immediately
3. Click **Critical** card to see affected stations

### Task 2: Find Stations with Problems
1. Click **🚨 Critical** card OR
2. Select **Filter Status: Critical** dropdown OR
3. Search for specific district/station

### Task 3: Identify Heavy Rainfall Areas
1. Look at **📈 Rainfall Comparison** chart
2. Check **Max Rainfall** card
3. Click station in table for details

### Task 4: Export Data for Reporting
1. Set desired **Time Window**
2. Apply any filters (optional)
3. Click **📥 Export CSV** button
4. File downloads: `station-overview-15min-2025-01-01.csv`
5. Open in Excel/Google Sheets

### Task 5: Monitor in Real-Time
1. Check **Auto Refresh** checkbox
2. Select **Interval** (recommend 60s)
3. Leave tab open - dashboard auto-updates
4. Watch **Last refresh** timestamp

### Task 6: Investigate Specific Station
1. **Option A:** Click station row in table
2. **Option B:** Click marker on map
3. **Option C:** Click station in Top 10 chart
4. Detailed page opens with full history

### Task 7: Compare Districts
1. Use **Search** box to filter by district name
2. Check **Sum (Window)** column for totals
3. Export CSV for cross-district analysis

---

## 🔍 Filtering Tips

### Quick Filters
- **Health Cards**: Click Operational/Warning/Critical/Reporting card
- **Show All Button**: Resets all filters instantly

### Combined Filtering
You can use multiple filters together:
```
Time Window: Last 1 hour
Filter Status: Warning
Search: Dehradun
```
→ Shows only Warning stations in Dehradun from last hour

### Filter Combinations
| Use Case | Filter Setup |
|----------|--------------|
| Good stations in Haridwar | Status: Good + Search: Haridwar |
| Critical stations last 15min | Window: 15min + Status: Critical |
| All Dehradun stations | Search: Dehradun only |
| Stations with alerts | Status: Warning or Critical |

---

## 📥 Export Guide

### CSV Export Format
File includes all visible columns:
```csv
"Status","Station Name","District","Type","Latest Reading","Latest Rain (mm)","Sum Rain (mm)","Battery (V)","Temperature (°C)","Humidity (%)","Freshness","Alerts"
"Good","Station ABC","Dehradun","ARG","1/1/2025, 12:00:00 PM","2.50","5.20","12.5","25.3","65","5 min",""
```

### Use Cases
- **Daily Reports**: Export at end of day
- **Incident Analysis**: Export when alerts occur
- **Trend Analysis**: Export hourly for 24-hour dataset
- **Stakeholder Sharing**: Email CSV to management

---

## 🔄 Auto-Refresh Best Practices

### Recommended Settings
| Scenario | Interval | Reason |
|----------|----------|--------|
| Normal monitoring | 60s | Balances freshness and server load |
| Active weather event | 30s | Critical real-time monitoring |
| Background monitoring | 2min | Low resource usage |

### What Gets Updated?
✅ Health overview cards  
✅ Summary metrics  
✅ Rainfall bar chart  
✅ Status doughnut chart  
✅ Station table  
✅ Map markers  
✅ Last refresh timestamp

---

## 🎨 Visual Indicators

### Color Codes
- **Green** 🟢 = Operational, no issues
- **Orange** 🟠 = Warning, needs attention
- **Red** 🔴 = Critical, immediate action required
- **Blue** 🔵 = Informational

### Alert Chips
Small colored badges showing alert types:
- `low battery` - Yellow background
- `high rainfall` - Red background
- `stale data` - Yellow background
- `no data 15min` - Red background

---

## 🚨 Alert Interpretation

### Alert Types
| Alert | Meaning | Action |
|-------|---------|--------|
| **No data in last 15 min** | Station offline | Check connectivity |
| **Low battery (<11.5V)** | Battery dying | Replace/charge battery |
| **High rainfall (>80mm)** | Extreme weather | Activate protocols |
| **Stale data (>3h)** | Communication issue | Check network |

### Priority Levels
1. **Critical** (Red) = Act immediately
2. **Warning** (Yellow) = Monitor closely
3. **Good** (Green) = Normal operation

---

## 💡 Pro Tips

### 1. Keyboard Shortcuts
- `Ctrl+F` → Quick search within table
- `F5` → Manual page refresh
- `Esc` → Clear search box

### 2. Workflow Optimization
Morning routine:
1. Open dashboard
2. Check Health Overview
3. Enable Auto-Refresh (60s)
4. Address any Critical alerts
5. Export CSV for records

### 3. Multiple Monitors
- Monitor 1: Dashboard (full screen)
- Monitor 2: Detailed station views
- Monitor 3: Email alerts

### 4. Bookmarks
Save filtered views:
```
Critical Stations:
http://localhost:5173/fifteen-min-dashboard.html#status=danger

Dehradun District:
http://localhost:5173/fifteen-min-dashboard.html#search=Dehradun
```

---

## 🆘 Troubleshooting

### Issue: Dashboard not loading
**Solution**: Check if backend is running
```bash
cd c:\weather-portal\backend
node server.js
```

### Issue: No data showing
**Solution**: 
1. Check API endpoint: `http://localhost:8001/api/rainfall/overview-15min`
2. Verify database connection
3. Check browser console for errors (F12)

### Issue: Charts not displaying
**Solution**:
1. Hard refresh (Ctrl+Shift+R)
2. Check Chart.js loaded (view source)
3. Check console for JavaScript errors

### Issue: Map not loading
**Solution**:
1. Check internet connection (OpenStreetMap tiles)
2. Verify Leaflet.js loaded
3. Check station GPS coordinates in database

### Issue: Export button not working
**Solution**:
1. Check if data is loaded (lastData variable)
2. Check browser console for errors
3. Try different browser

---

## 📞 Support

### Check These First
1. Browser console (F12) for errors
2. Network tab for failed API calls
3. Backend terminal for server errors

### Common Error Messages
- "Failed to load overview" → Backend not running
- "No stations match the filters" → Too restrictive filters
- "No data to export" → Load data first

---

## 🎓 Training Scenarios

### Scenario 1: Heavy Rainfall Alert
1. Dashboard shows Critical: 5 stations
2. Click Critical card to filter
3. Check Rainfall Comparison chart
4. Click highest station in table
5. Review detailed history
6. Export CSV for incident report

### Scenario 2: Multiple Stations Offline
1. Dashboard shows 15 Critical stations
2. Freshness shows >3 hours
3. Search by district to group issues
4. Check map for geographic pattern
5. Identify network issue area
6. Contact field team

### Scenario 3: Battery Maintenance
1. Filter Status: Warning
2. Look for "low battery" alert chips
3. Export CSV list
4. Plan maintenance schedule
5. Track battery replacements

---

**Dashboard Version:** 2.0  
**Last Updated:** January 2025  
**Questions?** Contact: jagadhishwar_reddy@seenxtmatrix.com
