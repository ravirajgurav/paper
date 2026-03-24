const db = require('../config/db');

// GET /api/portfolio — holdings + analytics
exports.getPortfolio = async (req, res) => {
  const user_id = req.user.user_id;
  try {
    const [[user]] = await db.query(
      'SELECT name, email, virtual_cash FROM users WHERE user_id = ?', [user_id]
    );
    const [holdings] = await db.query(
      'SELECT p.*, s.company_name, s.sector FROM portfolio p JOIN stocks s ON p.symbol = s.symbol WHERE p.user_id = ? AND p.quantity > 0',
      [user_id]
    );
    res.json({ user, holdings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// GET /api/portfolio/analytics — win/loss stats
exports.getAnalytics = async (req, res) => {
  const user_id = req.user.user_id;
  try {
    const [[stats]] = await db.query(`
      SELECT
        COUNT(*)                                                                  AS total_trades,
        IFNULL(SUM(is_profit), 0)                                                 AS wins,
        COUNT(*) - IFNULL(SUM(is_profit), 0)                                      AS losses,
        ROUND(IFNULL(SUM(is_profit) * 100.0 / NULLIF(COUNT(*), 0), 0), 2)         AS win_rate,
        ROUND(IFNULL(SUM(CASE WHEN is_profit=1 THEN realized_pnl ELSE 0 END), 0), 2) AS total_profit,
        ROUND(ABS(IFNULL(SUM(CASE WHEN is_profit=0 THEN realized_pnl ELSE 0 END), 0)), 2) AS total_loss,
        ROUND(IFNULL(SUM(realized_pnl), 0), 2)                                    AS net_pnl,
        ROUND(IFNULL(MAX(realized_pnl), 0), 2)                                    AS best_trade,
        ROUND(IFNULL(MIN(realized_pnl), 0), 2)                                    AS worst_trade
      FROM trade_pnl WHERE user_id = ?
    `, [user_id]);

    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};