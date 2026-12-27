const express = require('express');
const router = express.Router();
const { cacheResponse, invalidateOnMutation } = require('../utils/responseCache');
const { 
  getCategories, createCategory, updateCategory, deleteCategory, bulkCategoryAction 
} = require('../controllers/categoryController');

router.get('/', cacheResponse('categories', 180), getCategories);
router.post('/', invalidateOnMutation('categories'), createCategory);
router.put('/:id', invalidateOnMutation('categories'), updateCategory);
router.delete('/:id', invalidateOnMutation('categories'), deleteCategory);
router.post('/bulk', invalidateOnMutation('categories'), bulkCategoryAction);

module.exports = router;
