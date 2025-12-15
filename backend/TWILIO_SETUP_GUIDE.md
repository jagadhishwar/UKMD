# 📱 Twilio SMS & WhatsApp Setup Guide

## Quick Setup (5 minutes)

### Step 1: Create Twilio Account (Free Trial)
1. Go to: https://www.twilio.com/try-twilio
2. Sign up for a free trial account
3. You'll get **$15 USD trial credit** (enough for ~500 SMS messages)

### Step 2: Get Your Credentials
After signup, you'll see your dashboard:

1. Account SID: copy from dashboard (do not commit to Git)
2. Auth Token: click "Show" and copy (do not commit to Git)
3. Phone Number: Click "Get a Trial Number" (format: `+1234567890`)

### Step 3: Configure Environment Variables

Edit `backend/.env` and add (example placeholders only):

```env
TWILIO_SID=<your_twilio_sid>
TWILIO_TOKEN=<your_twilio_auth_token>
TWILIO_FROM=<your_twilio_number>
```

### Step 4: Verify Phone Numbers (Trial Account)

⚠️ **Trial accounts can only send to verified numbers**

1. Go to: https://console.twilio.com/us1/develop/phone-numbers/manage/verified
2. Click "Add a new number"
3. Enter the phone number you want to test (e.g., `+919876543210`)
4. Verify via SMS code

### Step 5: WhatsApp Sandbox Setup (Optional)

For WhatsApp testing (free):

1. Go to: https://console.twilio.com/us1/develop/sms/try-it-out/whatsapp-learn
2. Send the join code from your WhatsApp to the sandbox number shown
3. Update `.env`:
   ```env
   TWILIO_FROM=whatsapp:+14155238886
   ```

## Testing

### Test SMS Only
```powershell
# Add your verified number to config
# Then trigger alerts
Invoke-RestMethod http://localhost:8001/api/alerts
```

### Monitor Logs
Watch for:
- `📱 SMS sent to +91...`
- `💬 WhatsApp sent to +91...`
- `❌ SMS send failed...` (check error message)

## Common Issues

### "The number +91... is unverified"
- **Solution**: Verify the number in Twilio Console (see Step 4)

### "The 'From' number whatsapp:+1... is not a valid"
- **Solution**: 
  - For SMS: Use regular number format `+1234567890`
  - For WhatsApp: Use `whatsapp:+14155238886` (Twilio sandbox)
  - Cannot send both from same number; our code handles this automatically

### "Insufficient funds"
- **Solution**: Add credit to Twilio account or use trial credit wisely

## Upgrade to Production

Once testing is complete:

1. **Remove trial restrictions**: Upgrade account in Twilio Console
2. **WhatsApp Business**: Apply for WhatsApp Business API access
3. **Sender ID**: Register your sender name/number for SMS

## Cost Estimates (India)

- **SMS**: ~₹0.50 - ₹1.00 per message
- **WhatsApp**: ~₹0.30 - ₹0.50 per message
- **Trial Credit**: $15 ≈ ₹1,250 (free for testing)

## Alternative (Free for Development)

If you want to skip Twilio setup for now:
- Use **Telegram only** (already configured)
- Use **Email only** (already working)
- SMS/WhatsApp will be skipped gracefully with warning logs
