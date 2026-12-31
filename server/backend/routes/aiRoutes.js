const express = require('express');
const router = express.Router();
const {
  getAiStatus,
  getAiHistory,
  clearAiHistory,
  chatWithAssistant
} = require('../controllers/aiController');

router.get('/status', getAiStatus);
router.get('/history', getAiHistory);
router.delete('/history', clearAiHistory);
router.post('/chat', chatWithAssistant);

module.exports = router;
