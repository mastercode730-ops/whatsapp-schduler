const express = require('express');
const { db } = require('../db');
const { verifyPassword, signToken, requireAuth } = require('../services/auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const uname = String(username || '').trim().toLowerCase();
  const pwd = String(password || '');

  if (!uname || !pwd) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const user = db
    .prepare('SELECT * FROM users WHERE lower(username) = ?')
    .get(uname);

  if (!user || !verifyPassword(pwd, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  if (user.status !== 'active') {
    return res.status(403).json({ error: 'This account has been disabled.' });
  }

  const token = signToken({
    uid: user.id,
    username: user.username,
    role: user.role,
  });

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    },
  });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// POST /api/auth/logout
router.post('/logout', (_req, res) => {
  res.json({ success: true });
});

module.exports = router;
