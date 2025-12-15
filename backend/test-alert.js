// Quick test script to trigger alerts
async function testAlerts() {
  try {
    console.log('🧪 Triggering alerts...');
    const response = await fetch('http://localhost:3000/api/alerts');
    const data = await response.json();
    console.log('✅ Response:', JSON.stringify(data, null, 2));
    console.log('\n📧 Check your email for the HTML table format');
    console.log('🐦 Check Telegram (@reportJagabot) for the alert message');
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
  process.exit(0);
}

testAlerts();
