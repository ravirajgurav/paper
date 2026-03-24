const db     = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');

const DEFAULT_VIRTUAL_CASH = 1_000_000;

exports.register = async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ error: 'All fields required.' });
  try {
    const [existing] = await db.query(
      'SELECT user_id FROM users WHERE email = ?', [email]
    );
    if (existing.length > 0)
      return res.status(400).json({ error: 'Email already registered.' });
    const hashed = await bcrypt.hash(password, 10);
    await db.query(
      'INSERT INTO users (name, email, password, virtual_cash) VALUES (?, ?, ?, ?)',
      [name, email, hashed, DEFAULT_VIRTUAL_CASH]
    );
    res.status(201).json({ message: 'Account created!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  try {
    const [rows] = await db.query(
      'SELECT * FROM users WHERE email = ?', [email]
    );
    if (rows.length === 0)
      return res.status(400).json({ error: 'Invalid email or password.' });
    const user  = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match)
      return res.status(400).json({ error: 'Invalid email or password.' });
    const token = jwt.sign(
      { user_id: user.user_id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    res.json({ token, user: { user_id: user.user_id, name: user.name, email: user.email, virtual_cash: user.virtual_cash } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};