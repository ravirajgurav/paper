const router = require('express').Router();
const auth   = require('../middleware/authMiddleware');
const { getPortfolio, getAnalytics } = require('../controllers/portfolioController');

router.get('/',          auth, getPortfolio);
router.get('/analytics', auth, getAnalytics);

module.exports = router;