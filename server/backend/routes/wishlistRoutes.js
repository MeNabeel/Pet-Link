const express = require('express');
const router = express.Router();
const {
  addToWishlist,
  removeFromWishlist,
  getWishlist,
  addProductToWishlist,
  removeProductFromWishlist,
  getProductWishlist
} = require('../controllers/wishlistController');

router.get('/owner/:userId', getWishlist);
router.post('/add', addToWishlist);
router.post('/remove', removeFromWishlist);

// Synced Store Product Favorites (Web + Mobile)
if (getProductWishlist) {
  router.get('/products/owner/:userId', getProductWishlist);
  router.post('/products/add', addProductToWishlist);
  router.post('/products/remove', removeProductFromWishlist);
}

module.exports = router;
