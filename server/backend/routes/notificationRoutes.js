const express = require('express');
const router = express.Router();
const { verifyAuth } = require('../middleware/authMiddleware');
const {
  getNotifications,
  markNotificationRead,
  markAllRead,
  dismissNotification
} = require('../controllers/supabase/notificationController');

router.get('/', verifyAuth, getNotifications);
router.put('/read-all', verifyAuth, markAllRead);
router.put('/:id/read', verifyAuth, markNotificationRead);
router.delete('/:id', verifyAuth, dismissNotification);

module.exports = router;
