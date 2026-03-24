const db = require('../config/db');

// POST /api/orders/buy
exports.buyStock = async (req, res) => {
  const { symbol, quantity, price, order_type } = req.body;
  const user_id = req.user.user_id;

  if (!symbol || !quantity || !price)
    return res.status(400).json({ error: 'Symbol, quantity and price required.' });

  const total_amount = +(quantity * price).toFixed(2);

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Check user cash
    const [[user]] = await conn.query(
      'SELECT virtual_cash FROM users WHERE user_id = ?', [user_id]
    );
    if (user.virtual_cash < total_amount) {
      await conn.rollback();
      return res.status(400).json({ error: 'Insufficient virtual cash.' });
    }

    // 2. Deduct cash
    await conn.query(
      'UPDATE users SET virtual_cash = virtual_cash - ? WHERE user_id = ?',
      [total_amount, user_id]
    );

    // 3. Update portfolio (INSERT or UPDATE avg price)
    const [[holding]] = await conn.query(
      'SELECT * FROM portfolio WHERE user_id = ? AND symbol = ?',
      [user_id, symbol]
    );

    if (holding) {
      const newQty = holding.quantity + quantity;
      const newAvg = +((holding.quantity * holding.avg_buy_price + quantity * price) / newQty).toFixed(2);
      await conn.query(
        'UPDATE portfolio SET quantity = ?, avg_buy_price = ? WHERE user_id = ? AND symbol = ?',
        [newQty, newAvg, user_id, symbol]
      );
    } else {
      await conn.query(
        'INSERT INTO portfolio (user_id, symbol, quantity, avg_buy_price) VALUES (?, ?, ?, ?)',
        [user_id, symbol, quantity, price]
      );
    }

    // 4. Record the order
    const [result] = await conn.query(
      'INSERT INTO orders (user_id, symbol, order_type, side, quantity, price, total_amount) VALUES (?, ?, ?, "BUY", ?, ?, ?)',
      [user_id, symbol, order_type || 'MARKET', quantity, price, total_amount]
    );

    await conn.commit();
    res.json({
      message: `Bought ${quantity} shares of ${symbol} at ₹${price}`,
      order_id: result.insertId,
      total_amount,
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
};

// POST /api/orders/sell
exports.sellStock = async (req, res) => {
  const { symbol, quantity, price, order_type } = req.body;
  const user_id = req.user.user_id;

  if (!symbol || !quantity || !price)
    return res.status(400).json({ error: 'Symbol, quantity and price required.' });

  const total_amount = +(quantity * price).toFixed(2);

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Check holdings
    const [[holding]] = await conn.query(
      'SELECT * FROM portfolio WHERE user_id = ? AND symbol = ?',
      [user_id, symbol]
    );
    if (!holding || holding.quantity < quantity) {
      await conn.rollback();
      return res.status(400).json({ error: 'Not enough shares to sell.' });
    }

    // 2. Calculate realized P&L
    const realized_pnl  = +((price - holding.avg_buy_price) * quantity).toFixed(2);
    const pnl_pct       = +((realized_pnl / (holding.avg_buy_price * quantity)) * 100).toFixed(2);
    const is_profit     = realized_pnl >= 0 ? 1 : 0;
    const avg_buy_price = holding.avg_buy_price;

    // 3. Add cash back
    await conn.query(
      'UPDATE users SET virtual_cash = virtual_cash + ? WHERE user_id = ?',
      [total_amount, user_id]
    );

    // 4. Update or delete holding
    const newQty = holding.quantity - quantity;
    if (newQty === 0) {
      await conn.query(
        'DELETE FROM portfolio WHERE user_id = ? AND symbol = ?',
        [user_id, symbol]
      );
    } else {
      await conn.query(
        'UPDATE portfolio SET quantity = ? WHERE user_id = ? AND symbol = ?',
        [newQty, user_id, symbol]
      );
    }

    // 5. Record order
    const [result] = await conn.query(
      'INSERT INTO orders (user_id, symbol, order_type, side, quantity, price, total_amount) VALUES (?, ?, ?, "SELL", ?, ?, ?)',
      [user_id, symbol, order_type || 'MARKET', quantity, price, total_amount]
    );

    // 6. Record P&L
    await conn.query(
      'INSERT INTO trade_pnl (order_id, user_id, symbol, quantity, avg_buy_price, sell_price, realized_pnl, pnl_pct, is_profit) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [result.insertId, user_id, symbol, quantity, avg_buy_price, price, realized_pnl, pnl_pct, is_profit]
    );

    await conn.commit();
    res.json({
      message: `Sold ${quantity} shares of ${symbol} at ₹${price}`,
      order_id:    result.insertId,
      realized_pnl,
      pnl_pct,
      is_profit:   Boolean(is_profit),
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
};

// GET /api/orders/history
exports.getHistory = async (req, res) => {
  const user_id = req.user.user_id;
  try {
    const [orders] = await db.query(`
      SELECT o.*, p.realized_pnl, p.pnl_pct, p.is_profit
      FROM orders o
      LEFT JOIN trade_pnl p ON o.order_id = p.order_id
      WHERE o.user_id = ?
      ORDER BY o.created_at DESC
    `, [user_id]);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};