const https = require('https');

const TD_BASE = 'https://api.twelvedata.com';
const NSE_MIC = 'XNSE';

// Tiny in-memory cache to reduce API credits
let lastKey = null;
let lastAt = 0;
let lastPayload = null;
const CACHE_MS = 5000;

function httpsJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(
        url,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome Safari',
            Accept: 'application/json,text/plain,*/*',
          },
        },
        (res) => {
          let raw = '';
          res.on('data', (d) => (raw += d));
          res.on('end', () => {
            try {
              const json = JSON.parse(raw);
              // Twelve Data uses { status: "error", message: "...", code: ... } for many errors
              if (json?.status === 'error') {
                return reject(new Error(json?.message || 'Upstream error'));
              }
              resolve(json);
            } catch (e) {
              reject(new Error('Invalid upstream JSON'));
            }
          });
        }
      )
      .on('error', reject);
  });
}

function normSym(sym) {
  const s = String(sym || '').trim().toUpperCase();
  return s || null;
}

async function fetchQuote(symbol, apikey) {
  const url = `${TD_BASE}/quote?symbol=${encodeURIComponent(symbol)}&mic_code=${encodeURIComponent(
    NSE_MIC
  )}&apikey=${encodeURIComponent(apikey)}`;
  const q = await httpsJson(url);
  return {
    symbol,
    price: q?.close != null ? Number(q.close) : null,
    prevClose: q?.previous_close != null ? Number(q.previous_close) : null,
    open: q?.open != null ? Number(q.open) : null,
    dayHigh: q?.high != null ? Number(q.high) : null,
    dayLow: q?.low != null ? Number(q.low) : null,
    changePct: q?.percent_change != null ? Number(q.percent_change) : null,
    ts: q?.timestamp ? Number(q.timestamp) * 1000 : Date.now(),
  };
}

// GET /api/market/quotes?symbols=TCS,INFY
exports.getQuotes = async (req, res) => {
  try {
    const apikey = process.env.TWELVEDATA_API_KEY;
    if (!apikey) return res.status(500).json({ error: 'TWELVEDATA_API_KEY is not set' });

    const raw = String(req.query.symbols || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!raw.length) return res.status(400).json({ error: 'symbols is required' });

    const uniq = [...new Set(raw.map(normSym).filter(Boolean))].slice(0, 30);
    if (!uniq.length) return res.status(400).json({ error: 'No valid symbols' });

    const key = uniq.join(',');
    const now = Date.now();
    if (lastKey === key && lastPayload && now - lastAt < CACHE_MS) {
      return res.json(lastPayload);
    }

    // Fetch in parallel with a modest cap
    const quotesArr = await Promise.all(uniq.map((s) => fetchQuote(s, apikey).catch(() => null)));
    const out = {};
    for (const q of quotesArr) {
      if (!q || q.price == null) continue;
      out[q.symbol] = q;
    }

    const payload = { mode: 'REAL', quotes: out, mic_code: NSE_MIC };
    lastKey = key;
    lastAt = now;
    lastPayload = payload;

    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to fetch quotes' });
  }
};

