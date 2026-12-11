const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const path = require('path');

const app = express();
const db = new Database(path.join(__dirname, 'finance.db'));
db.pragma('journal_mode = WAL');
db.exec(`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('income','expense')),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  transaction_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS transactions_user_date ON transactions(user_id, transaction_date);`);

app.use(express.json({ limit: '20kb' }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-local-development-secret-before-deploying',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

const clean = v => typeof v === 'string' ? v.trim() : '';
const publicUser = u => ({ id: u.id, name: u.name, email: u.email });
const requireAuth = (req, res, next) => req.session.userId ? next() : res.status(401).json({ error: 'Please sign in to continue.' });

app.post('/api/auth/register', async (req, res) => {
  const name = clean(req.body?.name), email = clean(req.body?.email).toLowerCase(), password = req.body?.password;
  if (!name || name.length > 80) return res.status(400).json({ error: 'Enter your name (up to 80 characters).' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) return res.status(400).json({ error: 'Password must be 8–72 characters.' });
  if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) return res.status(409).json({ error: 'An account with this email already exists.' });
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run(name, email, hash);
    req.session.userId = Number(result.lastInsertRowid);
    res.status(201).json({ user: publicUser({ id: req.session.userId, name, email }) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not create account.' }); }
});

app.post('/api/auth/login', async (req, res) => {
  const email = clean(req.body?.email).toLowerCase(), password = req.body?.password;
  const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
  if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Could not start your session.' });
    req.session.userId = user.id;
    res.json({ user: publicUser(user) });
  });
});

app.post('/api/auth/logout', (req, res) => req.session.destroy(() => { res.clearCookie('connect.sid'); res.status(204).end(); }));
app.get('/api/auth/me', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not signed in.' });
  const user = db.prepare('SELECT id,name,email FROM users WHERE id=?').get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'Not signed in.' });
  res.json({ user });
});

function validateTransaction(body) {
  const type = body?.type, title = clean(body?.title), category = clean(body?.category), date = clean(body?.date);
  const amount = Number(body?.amount);
  if (!['income','expense'].includes(type)) return 'Choose income or expense.';
  if (!title || title.length > 100) return 'Description is required (up to 100 characters).';
  if (!category || category.length > 40) return 'Choose a category.';
  if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999) return 'Enter an amount greater than zero.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return 'Choose a valid date.';
  return { type, title, category, amount_cents: Math.round(amount * 100), transaction_date: date };
}

app.get('/api/transactions', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT id,type,title,category,amount_cents,transaction_date FROM transactions WHERE user_id=? ORDER BY transaction_date DESC,id DESC').all(req.session.userId);
  res.json(rows.map(t => ({ ...t, amount: t.amount_cents / 100 })));
});
app.post('/api/transactions', requireAuth, (req, res) => {
  const data = validateTransaction(req.body);
  if (typeof data === 'string') return res.status(400).json({ error: data });
  const result = db.prepare('INSERT INTO transactions(user_id,type,title,category,amount_cents,transaction_date) VALUES(@user_id,@type,@title,@category,@amount_cents,@transaction_date)').run({ ...data, user_id: req.session.userId });
  res.status(201).json({ id: Number(result.lastInsertRowid), ...data, amount: data.amount_cents / 100 });
});
app.put('/api/transactions/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id), data = validateTransaction(req.body);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid transaction ID.' });
  if (typeof data === 'string') return res.status(400).json({ error: data });
  const result = db.prepare('UPDATE transactions SET type=@type,title=@title,category=@category,amount_cents=@amount_cents,transaction_date=@transaction_date WHERE id=@id AND user_id=@user_id').run({ ...data, id, user_id: req.session.userId });
  if (!result.changes) return res.status(404).json({ error: 'Transaction not found.' });
  res.json({ id, ...data, amount: data.amount_cents / 100 });
});
app.delete('/api/transactions/:id', requireAuth, (req, res) => {
  const result = db.prepare('DELETE FROM transactions WHERE id=? AND user_id=?').run(Number(req.params.id), req.session.userId);
  if (!result.changes) return res.status(404).json({ error: 'Transaction not found.' });
  res.status(204).end();
});
app.get('/api/summary', requireAuth, (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : new Date().toISOString().slice(0,7);
  const totals = db.prepare(`SELECT type,SUM(amount_cents) AS total,COUNT(*) AS count FROM transactions WHERE user_id=? AND substr(transaction_date,1,7)=? GROUP BY type`).all(req.session.userId, month);
  const byType = Object.fromEntries(totals.map(r => [r.type, { total: r.total || 0, count: r.count }]));
  const recent = db.prepare('SELECT id,type,title,category,amount_cents,transaction_date FROM transactions WHERE user_id=? ORDER BY transaction_date DESC,id DESC LIMIT 6').all(req.session.userId);
  const trend = db.prepare(`SELECT substr(transaction_date,1,7) AS month,type,SUM(amount_cents) AS total FROM transactions WHERE user_id=? AND transaction_date>=date('now','start of month','-5 months') GROUP BY month,type ORDER BY month`).all(req.session.userId);
  res.json({ month, income_cents: byType.income?.total || 0, expense_cents: byType.expense?.total || 0, income_count: byType.income?.count || 0, expense_count: byType.expense?.count || 0, recent: recent.map(t => ({ ...t, amount: t.amount_cents / 100 })), trend });
});

app.use('/api', (err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Something went wrong. Please try again.' }); });
const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`Expense Tracker is ready at http://localhost:${port}`));

