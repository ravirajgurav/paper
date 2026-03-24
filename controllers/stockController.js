const db = require('../config/db');

// GET /api/stocks — all stocks
exports.getAllStocks = async (req, res) => {
  try {
    const [stocks] = await db.query(
      'SELECT * FROM stocks ORDER BY sector, symbol'
    );
    res.json(stocks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// GET /api/stocks/:symbol — single stock
exports.getStock = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM stocks WHERE symbol = ?', [req.params.symbol]
    );
    if (rows.length === 0)
      return res.status(404).json({ error: 'Stock not found.' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};