const express = require('express');
const router = express.Router();
const { cacheResponse, invalidateOnMutation } = require('../utils/responseCache');
const {
  getMarketplacePets,
  getSimilarPets,
  reportListing
} = require('../controllers/marketplaceController');

router.get('/', cacheResponse('marketplace', 60), getMarketplacePets);
router.get('/similar/:petId', cacheResponse('marketplace', 90), getSimilarPets);
router.post('/report', invalidateOnMutation('marketplace'), reportListing);

module.exports = router;
