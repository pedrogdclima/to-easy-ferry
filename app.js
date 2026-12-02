require('dotenv').config();
const express     = require('express');
const path        = require('path');
const { Webhook } = require('svix');
const { getActiveAlerts, addAlert, getAllAlerts, updateAlert, deleteAlert } = require('./lib/alerts-store');
const { parseAlertEmail }  = require('./lib/email-parser');
const { requireAdmin, generateToken, COOKIE_NAME, COOKIE_OPTS } = require('./lib/admin-auth');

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

// ── Admin: login / logout / page ──────────────────────────────────────────
app.get('/admin/login', (_req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'admin', 'login.html'));
});

app.post('/admin/login', (req, res) => {
  const expected = process.env.ADMIN_PASSCODE;
  if (!expected || req.body.passcode !== expected) {
    return res.redirect('/admin/login?error=1');
  }
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${generateToken()}; ${COOKIE_OPTS}`);
  res.redirect('/admin');
});

app.get('/admin/logout', (_req, res) => {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; ${COOKIE_OPTS}; Max-Age=0`);
  res.redirect('/admin/login');
});

app.get('/admin', requireAdmin, (_req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'admin', 'index.html'));
});

// ── Admin API ──────────────────────────────────────────────────────────────
app.get('/api/admin/alerts', requireAdmin, (_req, res) => {
  res.json(getAllAlerts());
});

app.post('/api/admin/alerts', requireAdmin, (req, res) => {
  const { type, title, message, expiresAt = null } = req.body;
  if (!title || !message || !['info', 'warning', 'danger'].includes(type)) {
    return res.status(400).json({ error: 'invalid fields' });
  }
  if (title.length > 60)    return res.status(400).json({ error: 'title exceeds 60 characters' });
  if (message.length > 200) return res.status(400).json({ error: 'message exceeds 200 characters' });
  res.json(addAlert({ type, title, message, expiresAt }));
});

app.put('/api/admin/alerts/:id', requireAdmin, (req, res) => {
  const { type, title, message, expiresAt } = req.body;
  if (type && !['info', 'warning', 'danger'].includes(type)) {
    return res.status(400).json({ error: 'invalid type' });
  }
  if (title   && title.length   > 60)  return res.status(400).json({ error: 'title exceeds 60 characters' });
  if (message && message.length > 200) return res.status(400).json({ error: 'message exceeds 200 characters' });

  const updated = updateAlert(req.params.id, { type, title, message, expiresAt });
  if (!updated) return res.status(404).json({ error: 'not found' });
  res.json(updated);
});

app.delete('/api/admin/alerts/:id', requireAdmin, (req, res) => {
  if (!deleteAlert(req.params.id)) return res.status(404).json({ error: 'not found' });
  res.json({ deleted: true });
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
