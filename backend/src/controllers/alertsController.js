// src/controllers/alertsController.js
import db from "../db.js";
import { getStationsList } from "../utils/stationConfig.js";
import nodemailer from "nodemailer";
import twilio from "twilio";
import cron from "node-cron";
import { loadAlertsConfig, saveAlertsConfig } from "../utils/configStore.js";

// 🧠 Twilio & Mail Config
const TWILIO_SID = process.env.TWILIO_SID;
const TWILIO_TOKEN = process.env.TWILIO_TOKEN;
const FROM_SMS = process.env.TWILIO_FROM;
const FROM_WHATSAPP = process.env.TWILIO_WHATSAPP_FROM; // Optional WhatsApp sandbox
const ALERT_PHONE = process.env.ALERT_PHONE;   // comma-separated if multiple
const canSMS = !!(TWILIO_SID && TWILIO_TOKEN && FROM_SMS);
const canWhatsApp = !!(TWILIO_SID && TWILIO_TOKEN && FROM_WHATSAPP && FROM_WHATSAPP.toLowerCase().startsWith('whatsapp:'));
const client = canSMS ? twilio(TWILIO_SID, TWILIO_TOKEN) : null;

// Telegram (free demo channel)
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN; // e.g., 123456:ABC...
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;     // numeric chat id

// Generic SMTP config (supports Gmail, GoDaddy, Office365, cPanel, etc.)
const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com"; // e.g., smtpout.secureserver.net, smtp.office365.com
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "465", 10); // 465 (SSL) or 587 (STARTTLS)
const SMTP_SECURE = (process.env.SMTP_SECURE ?? (SMTP_PORT === 465 ? "true" : "false")).toString().toLowerCase() === "true";
const SMTP_USER = process.env.SMTP_USER || process.env.MAIL_USER;
const SMTP_PASS = process.env.SMTP_PASS || process.env.MAIL_PASS;
const FROM_EMAIL = process.env.SMTP_FROM || SMTP_USER;
const canEmail = !!(SMTP_HOST && SMTP_USER && SMTP_PASS);
const transporter = canEmail
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })
  : null;

// 🚨 Helper – find stations with alert conditions
async function getAlertStations() {
  // Use JSON config instead of station_master
  const stations = getStationsList();
  const alerts = [];
  const cfg = loadAlertsConfig();
  const batteryTh = cfg.thresholds?.battery ?? 11.5;
  const rainTh = cfg.thresholds?.rainfall ?? 80;
  const staleHoursTh = cfg.thresholds?.staleHours ?? 3;
  const noDataMinutes = 15; // Alert if no data in last 15 minutes
  
  for (const st of stations) {
    if (!st.table_name) continue;
    
    try {
      // Check for any data in last 15 minutes
      const last15min = new Date(Date.now() - noDataMinutes * 60 * 1000);
      const recentCheck = await db.query(`
        SELECT COUNT(*) as count
        FROM \`${st.table_name}\`
        WHERE ReportingTime >= ?
      `, [last15min.toISOString().slice(0, 19).replace('T', ' ')]);
      
      const hasRecentData = recentCheck[0]?.count > 0;
      
      // Get latest record for other checks
      const latest = await db.query(`
        SELECT \`Battery\`, \`Rain Daily\`, \`DateAndTime\`, \`ReportingTime\`
        FROM \`${st.table_name}\`
        ORDER BY COALESCE(\`ReportingTime\`, \`DateAndTime\`) DESC
        LIMIT 1
      `);
      
      if (latest.length) {
        const row = latest[0];
        const battery = row.Battery != null ? parseFloat(row.Battery) : null;
        const rainfall = row['Rain Daily'] != null ? parseFloat(row['Rain Daily']) : null;
        const updated_at = row.ReportingTime || row.DateAndTime;
        
        let hasAlert = false;
        let alertType = [];
        
        // Check: No data in last 15 minutes
        if (!hasRecentData) {
          hasAlert = true;
          alertType.push('No data in last 15 min');
        }
        
        // Check: Low battery
        if (battery != null && battery < batteryTh) {
          hasAlert = true;
          alertType.push('Low battery');
        }
        
        // Check: High rainfall
        if (rainfall != null && rainfall > rainTh) {
          hasAlert = true;
          alertType.push('High rainfall');
        }
        
        // Check: Stale data (older than threshold hours)
        if (updated_at) {
          const hoursDiff = (Date.now() - new Date(updated_at).getTime()) / (1000 * 60 * 60);
          if (hoursDiff > staleHoursTh) {
            hasAlert = true;
            alertType.push(`Stale data (${hoursDiff.toFixed(1)}h)`);
          }
        }
        
        if (hasAlert) {
          alerts.push({
            station_name: st.station_name,
            district: st.district,
            type: st.type,
            battery,
            rainfall,
            updated_at,
            alert_type: alertType.join(', ')
          });
        }
      } else {
        // No records at all in the table
        alerts.push({
          station_name: st.station_name,
          district: st.district,
          type: st.type,
          battery: null,
          rainfall: null,
          updated_at: null,
          alert_type: 'No data available'
        });
      }
    } catch (err) {
      // Skip tables that don't have required columns
      continue;
    }
  }
  
  return alerts;
}

// � Internal sender used by both HTTP route and scheduler
async function dispatchAlerts(alerts) {
  const results = { smsSent: 0, emailSent: false };
  if (!alerts || alerts.length === 0) return results;

  // Build professional formats: HTML table for email, concise text for SMS/WhatsApp
  const rows = alerts.map((a) => ({
    station: a.station_name,
    district: a.district,
    type: a.type || "-",
    battery: a.battery ?? "-",
    rainfall: a.rainfall ?? "-",
    updated: a.updated_at || "N/A",
    alertType: a.alert_type
  }));

  const htmlTable = `
    <div style="font-family:Segoe UI,Roboto,Arial,sans-serif;color:#111">
      <h2 style="margin:0 0 12px">USDMA Weather Alerts (${alerts.length})</h2>
      <p style="margin:0 0 12px">Generated at ${new Date().toLocaleString()}</p>
      <table style="border-collapse:collapse;width:100%">
        <thead>
          <tr>
            <th style="border:1px solid #ddd;padding:8px;background:#f5f5f5;text-align:left">Station</th>
            <th style="border:1px solid #ddd;padding:8px;background:#f5f5f5;text-align:left">District</th>
            <th style="border:1px solid #ddd;padding:8px;background:#f5f5f5;text-align:left">Type</th>
            <th style="border:1px solid #ddd;padding:8px;background:#f5f5f5;text-align:left">Alert</th>
            <th style="border:1px solid #ddd;padding:8px;background:#f5f5f5;text-align:left">Battery (V)</th>
            <th style="border:1px solid #ddd;padding:8px;background:#f5f5f5;text-align:left">Rainfall (mm)</th>
            <th style="border:1px solid #ddd;padding:8px;background:#f5f5f5;text-align:left">Last Update</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
              <tr>
                <td style="border:1px solid #ddd;padding:8px">${r.station}</td>
                <td style="border:1px solid #ddd;padding:8px">${r.district}</td>
                <td style="border:1px solid #ddd;padding:8px">${r.type}</td>
                <td style="border:1px solid #ddd;padding:8px;color:#b00020">${r.alertType}</td>
                <td style="border:1px solid #ddd;padding:8px">${r.battery}</td>
                <td style="border:1px solid #ddd;padding:8px">${r.rainfall}</td>
                <td style="border:1px solid #ddd;padding:8px">${r.updated}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
      <p style="margin-top:12px;color:#555">This email contains an HTML table for clarity and a text fallback for basic clients.</p>
    </div>`;

  const textMsg = rows
    .map(
      (r) =>
        `⚠️ ${r.station} (${r.district}) | ${r.alertType} | Bat:${r.battery}V | Rain:${r.rainfall}mm | At:${r.updated}`
    )
    .join("\n");

  // Truncate for SMS/WhatsApp (1600 char limit)
  const textMsgShort = textMsg.length > 1500 
    ? textMsg.substring(0, 1500) + `\n\n...${alerts.length - textMsg.substring(0,1500).split('\n').length + 1} more alerts (see email)` 
    : textMsg;

  // Recipients from JSON config with env fallbacks
  const cfg = loadAlertsConfig();
  const phoneList = cfg.recipients?.phones?.length
    ? cfg.recipients.phones
    : (ALERT_PHONE ? ALERT_PHONE.split(",").map((p) => p.trim()) : []);
  const emails = cfg.recipients?.emails?.length
    ? cfg.recipients.emails.join(",")
    : (process.env.ALERT_EMAILS || SMTP_USER || "");

  // 💬 SMS & WhatsApp delivery (same concise text)
  const smsResults = { sms: 0, whatsapp: 0 };
  
  if (!canSMS) {
    console.warn('📱 SMS disabled: TWILIO_SID, TWILIO_TOKEN, or TWILIO_FROM not configured');
    console.warn('   See TWILIO_SETUP_GUIDE.md for setup instructions');
  } else if (phoneList.length === 0) {
    console.warn('📱 No phone numbers configured. Add numbers in alerts-config.json or visit /sms-config.html');
  } else {
    for (const p of phoneList) {
      const phone = p.trim();
      if (!phone) continue;
      
      // SMS disabled (geographic restriction - US number cannot send to India)
      // Uncomment below if you get an India-capable Twilio number
      /*
      try {
        await client.messages.create({ body: textMsgShort, from: FROM_SMS, to: phone });
        smsResults.sms += 1;
        console.log(`📱 SMS sent to ${phone}`);
      } catch (e) {
        console.error(`❌ SMS send failed for ${phone}:`, e.message);
        if (e.code === 21608) {
          console.error(`   💡 Tip: Verify ${phone} in Twilio Console (trial account restriction)`);
        }
      }
      */
      
      // Send WhatsApp only if sandbox configured
      if (canWhatsApp) {
        const whatsappNumber = phone.startsWith('whatsapp:') ? phone : `whatsapp:${phone}`;
        const fromValue = FROM_WHATSAPP;
        try {
          if (!fromValue.toLowerCase().startsWith('whatsapp:+14155238886')) {
            console.warn(`⚠️ WhatsApp From looks unusual: '${fromValue}'. Expected 'whatsapp:+14155238886' for sandbox.`);
          }
          console.log(`🧪 WhatsApp attempt from='${fromValue}' to='${whatsappNumber}' len=${textMsgShort.length}`);
          await client.messages.create({ body: textMsgShort, from: fromValue, to: whatsappNumber });
          smsResults.whatsapp += 1;
          console.log(`💬 WhatsApp sent to ${phone}`);
        } catch (e) {
          console.error(`❌ WhatsApp send failed for ${phone}:`, e.message);
          if (String(e.message).toLowerCase().includes('channel')) {
            console.error(`   💡 Twilio couldn't find a WhatsApp channel for 'from=${fromValue}'.`);
            console.error(`   ✅ Ensure sandbox is joined on this Twilio account and 'from' is exactly 'whatsapp:+14155238886'.`);
          }
          if (String(e.message).includes('Join')) {
            console.error(`   💡 Tip: Join WhatsApp sandbox first - send 'join rockey-wrote' to +1 415 523 8886.`);
          }
        }
      }
    }
    
    if (!canWhatsApp && phoneList.length > 0) {
      console.warn('💬 WhatsApp disabled: Set TWILIO_WHATSAPP_FROM after joining sandbox');
      console.warn('   Visit: https://console.twilio.com/us1/develop/sms/try-it-out/whatsapp-learn');
    }
  }
  results.smsSent = smsResults.sms;
  results.whatsappSent = smsResults.whatsapp;

  // 🐦 Telegram (HTML table format)
  if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
    try {
      const telegramUrl = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
      
      // Build HTML table (Telegram supports HTML parse_mode)
      const header = `<b>⚠️ USDMA Weather Alerts (${alerts.length})</b>\n<i>Generated: ${new Date().toLocaleString()}</i>\n\n`;
      
      const tableRows = rows.slice(0, 50).map(r => { // Limit to 50 for message size
        const station = r.station.substring(0, 20);
        const district = r.district.substring(0, 12);
        const alert = r.alertType.substring(0, 35);
        const timestamp = String(r.updated || 'N/A').substring(0, 16);
        return `<b>${station}</b> | ${district}\n  🔴 ${alert}\n  🔋 ${r.battery}V | 🌧 ${r.rainfall}mm | 🕒 ${timestamp}`;
      });
      
      const footer = rows.length > 50 ? `\n\n<i>...showing 50 of ${rows.length} alerts. See email for complete list.</i>` : '';
      const message = header + tableRows.join('\n\n') + footer;
      
      // Telegram has 4096 char limit - chunk if needed
      const maxLen = 4000;
      const chunks = [];
      if (message.length <= maxLen) {
        chunks.push(message);
      } else {
        // Split into chunks
        let remaining = message;
        while (remaining.length > 0) {
          const chunk = remaining.substring(0, maxLen);
          const lastNewline = chunk.lastIndexOf('\n\n');
          if (lastNewline > 0 && remaining.length > maxLen) {
            chunks.push(remaining.substring(0, lastNewline));
            remaining = remaining.substring(lastNewline + 2);
          } else {
            chunks.push(chunk);
            remaining = remaining.substring(maxLen);
          }
        }
      }
      
      for (let i = 0; i < chunks.length; i++) {
        const chunkHeader = chunks.length > 1 ? `<b>[Part ${i+1}/${chunks.length}]</b>\n` : '';
        const resp = await fetch(telegramUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            chat_id: TELEGRAM_CHAT_ID, 
            text: chunkHeader + chunks[i],
            parse_mode: 'HTML'
          })
        });
        const data = await resp.json();
        if (!data.ok) {
          console.error(`❌ Telegram send failed (chunk ${i+1}):`, data.description);
        } else {
          console.log(`🐦 Telegram alert sent (chunk ${i+1}/${chunks.length})`);
        }
      }
    } catch (e) {
      console.error('❌ Telegram error:', e.message);
    }
  } else {
    console.warn('🐦 Telegram disabled: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID');
  }

  // 📧 Email (optional)
  if (transporter && emails) {
    try {
      await transporter.sendMail({
        from: FROM_EMAIL,
        to: emails,
        subject: `USDMA Weather Alerts (${alerts.length})`,
        text: textMsg,
        html: htmlTable,
      });
      results.emailSent = true;
      console.log("📧 Email alert sent");
    } catch (e) {
      // Handle Gmail app-password errors gracefully
      if (e && e.code === "EAUTH") {
        console.error(
          "❌ Email auth failed (EAUTH). If using Gmail, set up an App Password and configure MAIL_USER/MAIL_PASS. See: https://support.google.com/mail/?p=BadCredentials"
        );
      } else {
        console.error("❌ Email send failed:", e.message);
      }
    }
  } else {
    if (!canEmail) console.warn("✉️ Email disabled: MAIL_USER/MAIL_PASS not configured");
  }

  return results;
}

// � HTTP route: Send Email + SMS for alerts (on demand)
async function sendAlerts(req, res) {
  try {
    const alerts = await getAlertStations();
    if (!alerts.length) return res?.json ? res.json({ message: "✅ No alerts detected." }) : console.log("✅ No alerts detected.");

    const result = await dispatchAlerts(alerts);
    if (res?.json) return res.json({ success: true, sent: alerts.length, ...result });
    console.log("Alerts dispatched:", { count: alerts.length, ...result });
  } catch (err) {
    console.error("❌ Alert error:", err);
    if (res?.status) return res.status(500).json({ error: err.message });
    // In scheduler mode (no res), just log
  }
}

// 🕒 Auto-schedule every 15 minutes
cron.schedule("*/15 * * * *", async () => {
  console.log("⏰ Running automatic alert check...");
  try {
    const alerts = await getAlertStations();
    if (alerts.length > 0) {
      const result = await dispatchAlerts(alerts);
      console.log("Auto-alert dispatched:", { count: alerts.length, ...result });
    } else {
      console.log("✅ No alerts found at this time.");
    }
  } catch (e) {
    console.error("[Scheduler] Alert job error:", e);
  }
});
export { sendAlerts };

// ▶️ Alerts config endpoints (placeholder admin)
export async function getAlertsConfig(req, res) {
  try {
    const cfg = loadAlertsConfig();
    res.json(cfg);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

export async function updateAlertsConfig(req, res) {
  try {
    // Simple protection: require CSV_PASSWORD in query or header
    const pw = req.query.password || req.headers['x-admin-pass'];
    if (pw !== process.env.CSV_PASSWORD) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const { thresholds, recipients } = req.body || {};
    const cfg = saveAlertsConfig({ thresholds, recipients });
    res.json({ success: true, config: cfg });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// 📧 Test Email Endpoint
export async function sendTestEmail(req, res) {
  try {
    if (!canEmail) {
      return res.status(503).json({ 
        error: 'Email not configured', 
        message: 'SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are missing in environment variables' 
      });
    }

    const cfg = loadAlertsConfig();
    const testRecipient = cfg.recipients?.emails?.length 
      ? cfg.recipients.emails[0] 
      : (process.env.ALERT_EMAILS?.split(',')[0] || SMTP_USER);

    const testMessage = `🧪 Test Email from USDMA Weather Portal
    
This is a test email to verify your email configuration.

Configuration:
- SMTP Host: ${SMTP_HOST}
- SMTP Port: ${SMTP_PORT}
- Secure: ${SMTP_SECURE}
- From: ${FROM_EMAIL}
- To: ${testRecipient}

Email alerts are working correctly! ✅

Sent at: ${new Date().toLocaleString()}`;

    await transporter.sendMail({
      from: FROM_EMAIL,
      to: testRecipient,
      subject: '🧪 USDMA Weather Portal - Test Email',
      text: testMessage
    });

    console.log(`✅ Test email sent to ${testRecipient}`);
    res.json({ 
      success: true, 
      message: 'Test email sent successfully',
      recipient: testRecipient,
      smtp: {
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_SECURE,
        from: FROM_EMAIL
      }
    });
  } catch (err) {
    console.error('❌ Test email failed:', err);
    res.status(500).json({ 
      error: 'Failed to send test email', 
      message: err.message,
      code: err.code || 'UNKNOWN'
    });
  }
}

// 🧪 Test WhatsApp Endpoint
export async function testWhatsApp(req, res) {
  try {
    if (!canWhatsApp) {
      return res.status(503).json({
        error: 'WhatsApp not configured',
        message: 'Ensure TWILIO_SID, TWILIO_TOKEN, and TWILIO_WHATSAPP_FROM=whatsapp:+14155238886 are set',
      });
    }

    const cfg = loadAlertsConfig();
    const phoneList = cfg.recipients?.phones?.length
      ? cfg.recipients.phones
      : (ALERT_PHONE ? ALERT_PHONE.split(',').map((p) => p.trim()).filter(Boolean) : []);

    if (!phoneList.length) {
      return res.status(400).json({ error: 'No phone numbers configured', hint: 'Add to alerts-config.json or set ALERT_PHONE env' });
    }

    const toRaw = phoneList[0];
    const toWhats = toRaw.startsWith('whatsapp:') ? toRaw : `whatsapp:${toRaw}`;
    const fromWhats = FROM_WHATSAPP;
    const body = '🧪 WhatsApp test from USDMA Weather Portal';

    console.log(`🧪 WhatsApp attempt from='${fromWhats}' to='${toWhats}'`);
    const resp = await client.messages.create({ body, from: fromWhats, to: toWhats });

    return res.json({ success: true, sid: resp.sid, to: toWhats, from: fromWhats });
  } catch (e) {
    console.error('❌ WhatsApp test failed:', e);
    const msg = String(e.message || e);
    const tips = [];
    if (msg.toLowerCase().includes('channel')) {
      tips.push("Ensure sandbox joined on this Twilio account; 'from' must be 'whatsapp:+14155238886'.");
    }
    if (msg.includes('Join')) {
      tips.push("Join WhatsApp sandbox: send 'join rockey-wrote' to +1 415 523 8886.");
    }
    return res.status(500).json({ error: 'Failed to send WhatsApp test', message: msg, tips });
  }
}

// 🔎 Twilio Config Debug Endpoint
export async function debugTwilio(req, res) {
  try {
    const cfg = loadAlertsConfig();
    const phoneList = cfg.recipients?.phones?.length
      ? cfg.recipients.phones
      : (ALERT_PHONE ? ALERT_PHONE.split(',').map((p) => p.trim()).filter(Boolean) : []);

    const info = {
      twilioSid: TWILIO_SID || null,
      hasToken: Boolean(TWILIO_TOKEN),
      fromSms: FROM_SMS || null,
      fromWhatsApp: FROM_WHATSAPP || null,
      canSMS,
      canWhatsApp,
      firstPhone: phoneList[0] || null,
      toWhatsApp: (phoneList[0] ? (phoneList[0].startsWith('whatsapp:') ? phoneList[0] : `whatsapp:${phoneList[0]}`) : null),
      envPort: process.env.PORT || null,
    };
    res.json({ success: true, info });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
