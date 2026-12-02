const crypto = require('crypto');

const COOKIE_NAME = 'admin_token';
const COOKIE_OPTS = 'HttpOnly; SameSite=Strict; Path=/';

function generateToken() {
  return crypto
    .createHmac('sha256', process.env.ADMIN_PASSCODE)
    .update('to-easy-ferry-admin')
    .digest('hex');
}

function parseCookies(header) {
  if (!header) return {};
  const result = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    result[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  }
  return result;
}

function requireAdmin(req, res, next) {
  if (!process.env.ADMIN_PASSCODE) {
    return res.status(503).send('ADMIN_PASSCODE is not configured.');
  }
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (!token) return res.redirect('/admin/login');

  const expectedBuf = Buffer.from(generateToken(), 'hex');
  const tokenBuf    = Buffer.from(token,            'hex');

  if (tokenBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(tokenBuf, expectedBuf)) {
    return res.redirect('/admin/login');
  }

  next();
}

module.exports = { generateToken, requireAdmin, COOKIE_NAME, COOKIE_OPTS };
