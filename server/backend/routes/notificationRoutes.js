const express = require('express');
const router = express.Router();
const { verifyAuth } = require('../middleware/authMiddleware');
const {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllRead,
  dismissNotification
} = require('../controllers/supabase/notificationController');

router.get('/', verifyAuth, getNotifications);
router.get('/unread-count', verifyAuth, getUnreadCount);
router.put('/read-all', verifyAuth, markAllRead);
router.put('/:id/read', verifyAuth, markNotificationRead);
router.delete('/:id', verifyAuth, dismissNotification);

module.exports = router;
