require('dotenv').config();
const express     = require('express');
const path        = require('path');
const { Webhook } = require('svix');
const { getActiveAlerts, addAlert } = require('./lib/alerts-store');
const { parseAlertEmail }           = require('./lib/email-parser');

const app  = express();
const PORT = process.env.PORT || 3030;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({
  verify: (req, _res, buf) => { req.rawBody = buf; },
}));
app.use(express.urlencoded({ extended: false }));

// ── GET /api/alerts ────────────────────────────────────────────────────────
app.get('/api/alerts', (req, res) => {
  res.json(getActiveAlerts());
});

// ── POST /api/inbound-email (Resend webhook) ───────────────────────────────
app.post('/api/inbound-email', async (req, res) => {
  const signingSecret = process.env.RESEND_WEBHOOK_SECRET;
  if (signingSecret) {
    try {
      new Webhook(signingSecret).verify(req.rawBody, req.headers);
    } catch {
      return res.status(401).json({ error: 'invalid signature' });
    }
  } else {
    console.warn('RESEND_WEBHOOK_SECRET not set — skipping signature verification');
  }

  const data    = req.body.data ?? {};
  const subject = data.subject ?? '';
  const body    = data.text    ?? '';

  let alert;
  try {
    alert = await parseAlertEmail(subject, body);
  } catch (err) {
    console.error('email-parser error:', err);
    return res.status(500).json({ error: 'parse failed' });
  }

  if (!alert) return res.json({ stored: false, reason: 'not an alert' });

  const stored = addAlert(alert);
  res.json({ stored: true, id: stored.id });
});

// ── POST /api/test-alert (dev only — bypasses Claude) ─────────────────────
if (process.env.NODE_ENV !== 'production') {
  app.post('/api/test-alert', (req, res) => {
    const { type = 'warning', title, message, expiresAt = null } = req.body;
    if (!title || !message) {
      return res.status(400).json({ error: 'title and message are required' });
    }
    if (!['info', 'warning', 'danger'].includes(type)) {
      return res.status(400).json({ error: 'type must be info, warning, or danger' });
    }
    const stored = addAlert({ type, title, message, expiresAt });
    res.json({ stored: true, id: stored.id });
  });
}

app.listen(PORT, () => {
  console.log(`TO Easy Ferry → http://localhost:${PORT}`);
});
