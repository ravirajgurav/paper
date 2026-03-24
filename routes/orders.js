const router = require('express').Router();
const auth   = require('../middleware/authMiddleware');
const { buyStock, sellStock, getHistory } = require('../controllers/orderController');

router.post('/buy',     auth, buyStock);
router.post('/sell',    auth, sellStock);
router.get('/history',  auth, getHistory);

module.exports = router;