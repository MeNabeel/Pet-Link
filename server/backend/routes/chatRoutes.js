const express = require('express');
const router = express.Router();
const {
  getOrCreateConversation,
  getMessages,
  sendMessage,
  getUserConversations,
  deleteConversation,
  getUnreadChatCount,
  markConversationRead
} = require('../controllers/chatController');

router.post('/conversation', getOrCreateConversation);
router.delete('/conversation/:conversationId', deleteConversation);
if (markConversationRead) {
  router.put('/conversation/:conversationId/read', markConversationRead);
}
if (getUnreadChatCount) {
  router.get('/unread-count/:userId', getUnreadChatCount);
}
router.get('/messages/:conversationId', getMessages);
router.post('/message', sendMessage);
router.get('/user/:userId', getUserConversations);

module.exports = router;

