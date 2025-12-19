console.log("SERVER BOOTING");

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();

app.use(cors());
app.use(express.json());

// Database pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'KEEPER is alive', timestamp: new Date() });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'KEEPER is alive', timestamp: new Date(), user: 'Caveman' });
});

// Get user
app.get('/api/users/:email', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [req.params.email]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create user
app.post('/api/users/create', async (req, res) => {
  try {
    const { email, name, timezone, wake_time } = req.body;
    const [result] = await pool.query(
      'INSERT INTO users (email, name, timezone, wake_time) VALUES (?, ?, ?, ?)',
      [email, name, timezone, wake_time]
    );
    res.json({ success: true, user_id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get tasks for today
app.get('/api/tasks/today', async (req, res) => {
  try {
    const { user_id } = req.query;
    const [rows] = await pool.query(
      'SELECT * FROM tasks WHERE user_id = ? AND DATE(scheduled_date) = CURDATE() ORDER BY scheduled_time',
      [user_id]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get next task
app.get('/api/tasks/next', async (req, res) => {
  try {
    const { user_id } = req.query;
    const [rows] = await pool.query(
      `SELECT * FROM tasks WHERE user_id = ? AND DATE(scheduled_date) = CURDATE() AND status = 'pending' ORDER BY scheduled_time LIMIT 1`,
      [user_id]
    );
    if (rows.length === 0) return res.json({ message: 'All tasks done!' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Complete task
app.post('/api/tasks/complete', async (req, res) => {
  try {
    const { task_id } = req.body;
    await pool.query('UPDATE tasks SET status = "completed" WHERE id = ?', [task_id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Store memory
app.post('/api/memory/store', async (req, res) => {
  try {
    const { user_id, fact, category } = req.body;
    await pool.query('INSERT INTO memory (user_id, fact, category) VALUES (?, ?, ?)', [user_id, fact, category || 'general']);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get memory
app.get('/api/memory/retrieve', async (req, res) => {
  try {
    const { user_id, category } = req.query;
    let query = 'SELECT * FROM memory WHERE user_id = ?';
    let params = [user_id];
    if (category) {
      query += ' AND category = ?';
      params.push(category);
    }
    query += ' ORDER BY created_at DESC LIMIT 10';
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`KEEPER running on port ${PORT}`);
});
