const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../database/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const USER_COLS = 'id, name, username, email, role, department, designation, signature, must_change_password, created_at';

// GET /api/users  (admin: all users | user: just themselves)
router.get('/', authenticate, (req, res) => {
  if (req.user.role === 'admin') {
    const users = db
      .prepare(`SELECT ${USER_COLS} FROM users ORDER BY created_at DESC`)
      .all()
      .map(u => ({ ...u, must_change_password: u.must_change_password === 1 }));
    return res.json(users);
  }
  const user = db
    .prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`)
    .get(req.user.id);
  res.json([{ ...user, must_change_password: user.must_change_password === 1 }]);
});

// GET /api/users/list  — lightweight list for memo recipient picker
router.get('/list', authenticate, (req, res) => {
  const users = db
    .prepare('SELECT id, name, username, department, designation FROM users WHERE id != ? ORDER BY name ASC')
    .all(req.user.id);
  res.json(users);
});

// POST /api/users  (admin only — create user with temp password)
router.post('/', authenticate, requireAdmin, (req, res) => {
  const { name, username, department, designation, role, signature } = req.body;

  if (!name || !username) {
    return res.status(400).json({ message: 'Full name and username are required' });
  }

  const cleanUsername = username.toLowerCase().replace(/\s+/g, '_');

  const existingUsername = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUsername);
  if (existingUsername) return res.status(409).json({ message: 'Username already taken' });

  const tempPassword = 'Temp' + Math.floor(100000 + Math.random() * 900000);
  const hash = bcrypt.hashSync(tempPassword, 10);

  const result = db
    .prepare(`INSERT INTO users (name, username, email, password, role, department, designation, signature, must_change_password)
              VALUES (?, ?, 'no@email.com', ?, ?, ?, ?, ?, 1)`)
    .run(
      name,
      cleanUsername,
      hash,
      role || 'user',
      department || '',
      designation || '',
      signature || ''
    );

  res.status(201).json({
    message: 'User created',
    user: {
      id: result.lastInsertRowid,
      name,
      username: cleanUsername,
      role: role || 'user',
      department: department || '',
      designation: designation || '',
      signature: signature || '',
      must_change_password: true,
    },
    tempPassword,
  });
});

// PUT /api/users/:id  (admin only — update user details)
router.put('/:id', authenticate, requireAdmin, (req, res) => {
  const { name, username, email, department, designation, role, signature } = req.body;
  const { id } = req.params;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ message: 'User not found' });

  const cleanUsername = username
    ? username.toLowerCase().replace(/\s+/g, '_')
    : user.username;

  if (cleanUsername !== user.username) {
    const conflict = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(cleanUsername, id);
    if (conflict) return res.status(409).json({ message: 'Username already taken' });
  }

  db.prepare(`UPDATE users
              SET name = ?, username = ?, email = ?, department = ?, designation = ?, role = ?, signature = ?
              WHERE id = ?`)
    .run(
      name || user.name,
      cleanUsername,
      email !== undefined ? email.toLowerCase().trim() : user.email,
      department !== undefined ? department : user.department,
      designation !== undefined ? designation : user.designation,
      role || user.role,
      signature !== undefined ? signature : user.signature,
      id
    );

  res.json({ message: 'User updated' });
});

// DELETE /api/users/:id  (admin only)
router.delete('/:id', authenticate, requireAdmin, (req, res) => {
  const { id } = req.params;
  if (parseInt(id) === req.user.id) {
    return res.status(400).json({ message: 'You cannot delete your own account' });
  }
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(id);
  if (result.changes === 0) return res.status(404).json({ message: 'User not found' });
  res.json({ message: 'User deleted' });
});

// POST /api/users/:id/reset-password  (admin only)
router.post('/:id/reset-password', authenticate, requireAdmin, (req, res) => {
  const { id } = req.params;
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ message: 'User not found' });

  const tempPassword = 'Temp' + Math.floor(100000 + Math.random() * 900000);
  const hash = bcrypt.hashSync(tempPassword, 10);
  db.prepare('UPDATE users SET password = ?, must_change_password = 1 WHERE id = ?').run(hash, id);

  res.json({ message: 'Password reset', tempPassword });
});

module.exports = router;
