# 🚀 Weather Alert System - Complete Setup Summary

## ✅ What's Working Now

### 1. Email Alerts (FULLY CONFIGURED)
- ✅ Professional HTML table format
- ✅ GoDaddy SMTP configured
- ✅ Sending to: jagadhishwar_reddy@seenxtmatrix.com
- ✅ Automatic every 15 minutes

### 2. Telegram Alerts (FULLY CONFIGURED)
- ✅ Bot: @reportJagabot
- ✅ Concise text format for mobile
- ✅ Chat ID: 6792022553
- ✅ Automatic every 15 minutes

### 3. SMS & WhatsApp (READY - NEEDS TWILIO SETUP)
- ✅ Code implemented
- ✅ Dual delivery (SMS + WhatsApp per number)
- ✅ Web management interface
- ⚠️ Requires Twilio credentials

---

## 📱 SMS/WhatsApp Quick Setup (5 Minutes)

### Step 1: Get Twilio Free Trial
1. Visit: https://www.twilio.com/try-twilio
2. Sign up (no credit card for trial)
3. Get **$15 USD free credit** (~500 messages)

### Step 2: Get Credentials
From Twilio Dashboard:
- Account SID: use the value from your console (do not paste secrets in repo)
- Auth Token: use the value from your console (do not paste secrets in repo)
- Phone Number: Click "Get a Trial Number"

### Step 3: Update .env File
Add to `backend/.env` (keep secrets in .env, not in Git):
```env
TWILIO_SID=<your_twilio_sid>
TWILIO_TOKEN=<your_twilio_auth_token>
TWILIO_FROM=<your_twilio_number_or_whatsapp: +14155238886>
```

### Step 4: Verify Test Numbers
Trial accounts can only send to verified numbers:
1. Go to: https://console.twilio.com/us1/develop/phone-numbers/manage/verified
2. Add your phone number (e.g., +919876543210)
3. Verify via SMS code

### Step 5: Add Phone Numbers
**Option A: Web UI (Easiest)**
1. Open: http://localhost:5173/sms-config.html
2. Add numbers in +91... format
3. Click "Save" (password: admin123)

**Option B: JSON File**
Edit `backend/data/alerts-config.json`:
```json
{
  "recipients": {
    "phones": ["+919876543210", "+919123456789"]
  }
}
```

### Step 6: Restart & Test
```powershell
# Restart backend (Ctrl+C then npm run dev)
npm run dev

# Trigger test alert
Invoke-RestMethod http://localhost:8001/api/alerts
```

---

## 🔧 WhatsApp Setup (Optional)

### Using Twilio Sandbox (Free Testing)
1. Go to: https://console.twilio.com/us1/develop/sms/try-it-out/whatsapp-learn
2. Send join code from your WhatsApp to sandbox number
3. Update `.env`:
   ```env
   TWILIO_FROM=whatsapp:+14155238886
   ```

---

## 📊 What Happens When Alert Triggers

### Email (HTML Table)
```
+------------------+------------+--------+------------------------+
| Station          | District   | Alert  | Battery | Rain | Time |
+------------------+------------+--------+------------------------+
| AWS-Badrinath    | CHAMOLI    | No data| -V      | 0mm  | ...  |
+------------------+------------+--------+------------------------+
```

### SMS/WhatsApp (Concise Text)
```
⚠️ AWS-Badrinath (CHAMOLI) | No data in last 15 min | Bat:-V | Rain:0mm | At:...
⚠️ AWS-Ghangariya (CHAMOLI) | No data available | Bat:-V | Rain:-mm | At:N/A
```

### Telegram (Same as SMS)
Sent to @reportJagabot

---

## 🎛️ Configuration Management

### Web Interface
- **URL**: http://localhost:5173/sms-config.html
- **Features**:
  - Add/remove phone numbers
  - Adjust alert thresholds
  - Send test alerts
  - Password: `admin123`

### Direct JSON
`backend/data/alerts-config.json`:
```json
{
  "thresholds": {
    "battery": 11.4,
    "rainfall": 80,
    "staleHours": 3
  },
  "recipients": {
    "phones": ["+919876543210"],
    "emails": ["test@example.com"]
  }
}
```

---

## ⏰ Automatic Scheduling

Alerts run **every 15 minutes** automatically when backend is running:
- Checks all stations
- Sends Email + Telegram + SMS/WhatsApp
- Logs to console

---

## 🧪 Manual Testing

### Trigger Alerts Anytime
```powershell
Invoke-RestMethod http://localhost:8001/api/alerts
```

### Test Email Only
```powershell
Invoke-RestMethod http://localhost:8001/api/alerts/test-email
```

### Check Config
```powershell
Invoke-RestMethod http://localhost:8001/api/alerts/config
```

---

## 💰 Cost Estimates

### Twilio (India)
- **SMS**: ₹0.50 - ₹1.00 per message
- **WhatsApp**: ₹0.30 - ₹0.50 per message
- **Trial**: $15 ≈ ₹1,250 FREE

### Free Alternatives
- **Email**: ✅ Free (using your GoDaddy)
- **Telegram**: ✅ Free (unlimited)

---

## 📝 Environment Variables (.env)

```env
# Database
MYSQL_HOST=localhost
MYSQL_USER=root
MYSQL_PASSWORD=astra@123
MYSQL_DATABASE=amplaws_ukdrp
PORT=8001

# Email (Working ✅)
SMTP_HOST=smtpout.secureserver.net
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=jagadhishwar_reddy@seenxtmatrix.com
SMTP_PASS=Nandhu@9160
ALERT_EMAILS=jagadhishwar_reddy@seenxtmatrix.com

# Telegram (Working ✅)
TELEGRAM_BOT_TOKEN=8214323493:AAFWCZGftTRcEK21rPOutBYpe4a6YSf_YpQ
TELEGRAM_CHAT_ID=6792022553

# Twilio (Need to setup ⚠️)
TWILIO_SID=AC...
TWILIO_TOKEN=...
TWILIO_FROM=+1...

# Admin
CSV_PASSWORD=admin123
```

---

## 🆘 Troubleshooting

### "Twilio credentials not configured"
- ✅ Add TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM to .env
- ✅ Restart backend

### "The number +91... is unverified"
- ✅ Verify number in Twilio Console (trial restriction)

### "WhatsApp join required"
- ✅ Send join code to Twilio sandbox number first

### "No alerts detected"
- ✅ Normal - means all stations are healthy
- ✅ Adjust thresholds in sms-config.html to test

---

## 📚 Files Created/Modified

- ✅ `backend/src/controllers/alertsController.js` - Alert logic with SMS/WhatsApp
- ✅ `backend/data/alerts-config.json` - Recipients and thresholds
- ✅ `backend/.env` - Environment variables
- ✅ `frontend/sms-config.html` - Web management interface
- ✅ `backend/TWILIO_SETUP_GUIDE.md` - Detailed Twilio setup
- ✅ `backend/ALERT_SYSTEM_SUMMARY.md` - This file

---

## ✨ Features

- ✅ Multi-channel delivery (Email, Telegram, SMS, WhatsApp)
- ✅ Professional HTML email tables
- ✅ Mobile-friendly text format
- ✅ Web-based configuration UI
- ✅ Automatic scheduling (15 min intervals)
- ✅ Manual trigger support
- ✅ Graceful fallback (works without SMS/WhatsApp)
- ✅ Detailed error logging
- ✅ Trial-friendly (Twilio free credit)

---

**Ready to send alerts via Email + Telegram now!**
**Add Twilio credentials to enable SMS + WhatsApp (5 min setup)**
