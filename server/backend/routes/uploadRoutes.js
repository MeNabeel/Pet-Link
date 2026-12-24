const express = require('express');
const router = express.Router();
const {
  getUploadSignature,
  uploadSingle,
  uploadMultiple
} = require('../controllers/uploadController');

router.get('/signature', getUploadSignature);
router.post('/', uploadSingle);
router.post('/multiple', uploadMultiple);

module.exports = router;
