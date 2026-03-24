const router  = require('express').Router();
const auth    = require('../middleware/authMiddleware');
const { getAllStocks, getStock } = require('../controllers/stockController');

router.get('/',        auth, getAllStocks);
router.get('/:symbol', auth, getStock);

module.exports = router;