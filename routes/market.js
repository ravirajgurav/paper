const router = require('express').Router();
const { getQuotes } = require('../controllers/marketController');

router.get('/quotes', getQuotes);

module.exports = router;

