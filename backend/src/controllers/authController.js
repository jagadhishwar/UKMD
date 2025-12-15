export async function login(req, res) {
  try {
    const { username, password } = req.body || {};
    const u = process.env.ADMIN_USER || 'admin';
    const p = process.env.ADMIN_PASS || process.env.CSV_PASSWORD || 'admin123';
    const token = process.env.ADMIN_TOKEN || 'usdmatoken';

    if (username === u && password === p) {
      return res.json({ token });
    }
    return res.status(401).json({ error: 'Invalid credentials' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
