const express = require('express');
const router = express.Router();
const { cacheResponse, invalidateOnMutation } = require('../utils/responseCache');
const { 
  getProducts, getProductById, createProduct, updateProduct, duplicateProduct, deleteProduct, bulkProductAction 
} = require('../controllers/productController');

router.get('/', cacheResponse('products', 90), getProducts);
router.get('/:id', cacheResponse('products', 90), getProductById);
router.post('/', invalidateOnMutation('products'), createProduct);
router.put('/:id', invalidateOnMutation('products'), updateProduct);
router.post('/:id/duplicate', invalidateOnMutation('products'), duplicateProduct);
router.delete('/:id', invalidateOnMutation('products'), deleteProduct);
router.post('/bulk', invalidateOnMutation('products'), bulkProductAction);

module.exports = router;
