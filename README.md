# Weather Portal

A simple full-stack app for monitoring Uttarakhand stations with a Node.js/Express backend and a Vite + Leaflet frontend.

## Prerequisites
- Node.js 18+
- MySQL database with tables including `station_master` and one table per station (as used in backend queries)

## Backend

1. Environment
Create `backend/.env`:

```
PORT=8000
MYSQL_HOST=localhost
MYSQL_USER=root
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=weather

# Optional alerts
TWILIO_SID=
TWILIO_TOKEN=
TWILIO_FROM=
ALERT_PHONE=
MAIL_USER=
MAIL_PASS=
ALERT_EMAILS=
```

2. Install and run

```
cd backend
npm install
npm run dev
```

Backend will start on http://localhost:8000.

## Frontend

```
cd frontend
npm install
npm run dev
```

Open the printed local URL (typically http://localhost:5173). The UI loads map data from the backend at http://localhost:8000.

## Notes
- We standardized module format to CommonJS on backend for consistency with the current `package.json` (no "type":"module").
- Stations API now returns flattened fields so the frontend can directly read `latitude`, `longitude`, `Status`, `Battery`, etc.
- Alerts (SMS/Email) will be skipped gracefully if env vars are not configured.
- Heatmap will derive points from rainfall API if it contains coordinates; otherwise it falls back to station data.
