# Rainfall Heatmap System - Documentation

## 🌟 Overview
World-class rainfall heatmap visualization system for Uttarakhand Weather Portal with real-time monitoring, advanced analytics, and comprehensive export capabilities.

## 🎯 Features Implemented

### 1. Backend API Endpoints (`/api/rainfall`)

#### **GET /api/rainfall/heatmap**
- Aggregates rainfall data from all stations
- Parameters:
  - `timeRange`: '1hr', '6hr', '24hr', '7days', '30days'
  - `dataType`: 'hourly' or 'daily'
  - `district`: Filter by specific district (optional)
- Returns: Heatmap data with avg/max/min rainfall, intensity categories

#### **GET /api/rainfall/timeseries**
- Historical time-series data for individual stations
- Parameters:
  - `station`: Table name (required)
  - `hours`: Hours to look back (default: 24)
  - `interval`: Data interval in hours (default: 1)
- Returns: Time-series array with rainfall, temperature, battery, status

#### **GET /api/rainfall/statistics**
- Aggregated statistics grouped by district or type
- Parameters:
  - `timeRange`: Time period for analysis
  - `groupBy`: 'district' or 'type'
- Returns: Statistics with total, average, max, min rainfall per group

#### **GET /api/rainfall/export**
- Export rainfall data to CSV with password protection
- Parameters:
  - `timeRange`: Time period to export
  - `password`: CSV_PASSWORD from .env (required)
  - `district`: Filter by district (optional)
  - `format`: 'csv' or 'json' (default: csv)
- Returns: CSV file download or JSON data

#### **GET /api/rainfall/district-summary**
- Comprehensive district-wise rainfall summary
- Parameters:
  - `timeRange`: Time period for summary
- Returns: District summaries with active stations, total/avg/max rainfall

### 2. Frontend Heatmap Visualization

#### **File: rainfall-heatmap.html**
Full-screen interactive rainfall heatmap with modern dark theme UI

**Key Components:**
- **Control Panel** (right side):
  - Time range selector: 1hr, 6hr, 24hr, 7days, 30days
  - Data type toggle: Hourly vs Daily rainfall
  - District filter dropdown
  - Display toggles: Markers, Heatmap, Auto-refresh
  - Action buttons: Refresh, Export CSV, View Stats, District Summary

- **Statistics Panel** (left side):
  - Active Stations count
  - Total Rainfall sum
  - Average Rainfall
  - Max Rainfall
  - Last Updated timestamp

- **Legend** (bottom left):
  - Color-coded rainfall intensity scale
  - None: 0 mm (gray)
  - Light: 0-2.5 mm (blue)
  - Moderate: 2.5-10 mm (green)
  - Heavy: 10-50 mm (yellow)
  - Very Heavy: >50 mm (red)

- **Interactive Map**:
  - Dark theme CartoDB basemap
  - Uttarakhand boundary overlay
  - Heatmap layer using Leaflet.heat plugin
  - Station markers with size based on rainfall amount
  - Click markers to see detailed popup

#### **File: rainfall-heatmap.js**
JavaScript logic for data fetching, rendering, and interactions

**Key Functions:**
- `initMap()`: Initialize Leaflet map with dark theme
- `loadHeatmapData()`: Fetch rainfall data from API
- `renderHeatmap()`: Create heat layer with gradient colors
- `renderMarkers()`: Display station markers with popups
- `updateStatistics()`: Update stats panel with live data
- `exportToCSV()`: Password-protected CSV export
- `viewStatistics()`: Open detailed stats in new window
- `viewDistrictSummary()`: Open district summary in new window
- `setupAutoRefresh()`: Enable 15-minute auto-refresh

### 3. Dashboard Integration

#### **Updated: index.html & main.js**
- "Toggle Rainfall Heatmap" button in main dashboard
- Opens heatmap in new window (1400x900)
- Seamless integration with existing station monitoring

## 🎨 Design Highlights

### Visual Excellence
- **Dark Theme**: Modern dark UI with rgba backgrounds and backdrop blur
- **Gradient Buttons**: Beautiful gradient action buttons
- **Smooth Animations**: Hover effects, transitions, loading spinners
- **Responsive Layout**: Fixed panels with scrollable content
- **Color Coding**: Intuitive rainfall intensity colors

### User Experience
- **One-Click Access**: Open heatmap from main dashboard
- **Multiple Time Ranges**: Analyze data from 1 hour to 30 days
- **Real-Time Updates**: Auto-refresh option every 15 minutes
- **Password Protection**: Secure CSV exports
- **District Filtering**: Focus on specific regions
- **Toggle Layers**: Show/hide markers and heatmap independently

### Performance Optimizations
- **Efficient Queries**: Optimized SQL with time-based filtering
- **Data Caching**: Store current data for quick re-rendering
- **Layer Management**: Remove/add layers without full reload
- **Lazy Loading**: Districts loaded once on page load

## 📊 Data Flow

```
User Action → Frontend (rainfall-heatmap.js)
    ↓
API Request → Backend (/api/rainfall/*)
    ↓
Database Query → MySQL station tables
    ↓
Data Aggregation → Calculate avg/max/min/intensity
    ↓
JSON Response → Frontend
    ↓
Visualization → Leaflet map + heatmap layer
```

## 🔒 Security Features
- Password-protected CSV exports (uses CSV_PASSWORD from .env)
- CORS enabled for frontend-backend communication
- SQL injection prevention with parameterized queries
- Error handling for missing tables and invalid data

## 📦 Dependencies

### Backend
- Express.js (routing)
- MySQL2 (database)
- dotenv (environment variables)

### Frontend
- Leaflet 1.9.4 (mapping)
- Leaflet.heat 0.2.0 (heatmap layer)
- Modern browser with ES6+ support

## 🚀 Usage Instructions

### 1. Start Backend
```bash
cd c:\weather-portal\backend
node server.js
```
Backend runs on port 8001 (set in .env)

### 2. Open Dashboard
```
http://localhost:5173/index.html
```

### 3. Open Rainfall Heatmap
- Click "🌧️ Toggle Rainfall Heatmap" button
- Or directly access: `http://localhost:5173/rainfall-heatmap.html`

### 4. Interact with Heatmap
- Select time range (1hr to 30days)
- Choose data type (hourly or daily)
- Filter by district (optional)
- Toggle markers/heatmap display
- Click markers to see station details
- Export data to CSV (password required)
- View statistics and district summaries

## 📈 Analytics Features

### Heatmap View
- Visualize rainfall intensity across entire Uttarakhand
- Gradient colors show concentration of rainfall
- Zoom in/out for detailed analysis

### Statistics View
- District-wise breakdown
- Station-level details
- Total, average, max rainfall calculations
- Active station counts

### District Summary
- Comprehensive district reports
- List of all stations in each district
- Expandable station details
- Sorted by total rainfall (highest first)

### CSV Export
- Complete raw data export
- Includes all available fields:
  - Station metadata (name, district, type, coordinates)
  - Rainfall data (hourly, daily)
  - Weather data (temperature, pressure, snowfall)
  - Device data (battery, status)
  - Timestamps (reporting time, date/time)
- Password-protected access
- Filtered by time range and district

## 🎯 Rainfall Intensity Categories

| Category | Range (mm) | Color | Usage |
|----------|-----------|-------|-------|
| None | 0 | Gray | No rainfall detected |
| Light | 0-2.5 | Blue | Light drizzle, minimal impact |
| Moderate | 2.5-10 | Green | Steady rain, normal monitoring |
| Heavy | 10-50 | Yellow | Significant rainfall, watch alerts |
| Very Heavy | >50 | Red | Extreme rainfall, emergency alerts |

## 🔧 Configuration

### Environment Variables (.env)
```
PORT=8001
CSV_PASSWORD=admin123
MYSQL_DATABASE=amplaws_ukdrp
# ... other DB config
```

### Time Range Options
- `1hr`: Last 1 hour
- `6hr`: Last 6 hours
- `24hr`: Last 24 hours (default)
- `7days`: Last 7 days
- `30days`: Last 30 days

### Data Types
- `hourly`: Uses Rain_Hourly column
- `daily`: Uses Rain_Daily column

## 🌟 Best Practices

1. **Use appropriate time ranges**: Short ranges (1-6hr) for real-time monitoring, longer ranges (7-30 days) for trend analysis

2. **Enable auto-refresh**: For command center operations, enable 15-minute auto-refresh

3. **Filter by district**: When analyzing specific regions, use district filter for faster loading

4. **Toggle layers**: Hide markers when viewing heatmap for cleaner visualization

5. **Export regularly**: Download CSV backups at regular intervals for historical records

6. **Monitor statistics**: Keep stats panel visible to track overall rainfall trends

## 🎨 Customization Options

### Colors
- Edit gradient in `rainfall-heatmap.js` → `renderHeatmap()` function
- Modify legend colors in HTML

### Time Ranges
- Add custom ranges in `rainfallController.js` → `timeWindows` object
- Add buttons in HTML time-range-buttons section

### District Boundaries
- Replace `Uttarakhand.geojson` with custom boundary file
- Update path in `rainfall-heatmap.js` → `initMap()`

## 📱 Responsive Design
- Works on desktop browsers (recommended: 1400x900+)
- Control panel scrollable on smaller screens
- Mobile-friendly touch interactions
- Zoom controls for map navigation

## 🐛 Troubleshooting

**Heatmap not showing:**
- Check if stations have latitude/longitude
- Verify rainfall data exists for selected time range
- Enable heatmap toggle in display options

**CSV export fails:**
- Verify CSV_PASSWORD in .env matches entered password
- Check backend is running on correct port
- Ensure time range has available data

**Statistics show zero:**
- Stations may not have reported in selected time range
- Check database tables exist and have data
- Try longer time range (24hr or 7days)

**Map not loading:**
- Check internet connection (for tile loading)
- Verify Uttarakhand.geojson exists in frontend/public/
- Check browser console for errors

## 🎉 Success Criteria

✅ Backend API endpoints implemented
✅ Frontend heatmap page created
✅ Interactive controls functional
✅ Real-time data visualization
✅ CSV export with password protection
✅ Statistics and summaries
✅ District filtering
✅ Auto-refresh capability
✅ Dashboard integration
✅ World-class UI/UX design

## 🚀 Future Enhancements

- PDF report generation with charts
- Historical data playback with animation
- Comparison mode (two time periods side-by-side)
- Email report scheduling
- Alert threshold visualization
- Mobile app version
- Predictive rainfall analytics using ML
- Integration with satellite data

---

**Developed by:** Senior Full-Stack Developer & Architect
**Date:** October 20, 2025
**Version:** 1.0.0
**Status:** Production Ready ✅
