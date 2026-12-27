const { Pool } = require('pg');
const dotenv = require('dotenv');

dotenv.config();

let pool;
try {
  const initModule = require('../../database/supabase/init');
  pool = initModule.pool;
} catch (e) {
  // Fallback
}

if (!pool) {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const isSupabaseOrProd = process.env.NODE_ENV === 'production' || (connectionString && (connectionString.includes('supabase') || connectionString.includes('pooler.supabase.com')));
  pool = new Pool({
    connectionString,
    ssl: isSupabaseOrProd ? { rejectUnauthorized: false } : false
  });
}

const extractUserId = (req) => {
  return req.headers['x-requester-id'] || req.headers['x-user-id'] || req.user?.id || req.user?._id;
};

// Helper function to create notification programmatically
const createNotificationInternal = async (userId, title, message, type = 'General') => {
  if (!userId || !title) return null;
  try {
    const { rows } = await pool.query(`
      INSERT INTO notifications ("userId", title, message, type)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [userId, title, message, type]);
    return rows[0] || null;
  } catch (err) {
    console.error('Error creating notification internal:', err.message);
    return null;
  }
};

// @desc    Get user notifications (explicit lightweight columns + bounded limit)
// @route   GET /api/notifications
// @access  Private
const getNotifications = async (req, res) => {
  try {
    const userId = extractUserId(req);
    if (!userId || !pool) {
      return res.status(200).json({ success: true, notifications: [] });
    }

    const reqLimit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 30));
    const { rows } = await pool.query(`
      SELECT id, title, message, type, "isRead", "createdAt"
      FROM notifications
      WHERE "userId"::text = $1::text
      ORDER BY "createdAt" DESC
      LIMIT $2
    `, [String(userId), reqLimit]);

    return res.status(200).json({ success: true, notifications: rows || [] });
  } catch (err) {
    console.error('Error retrieving notifications:', err?.message || err);
    return res.status(200).json({ success: true, notifications: [] });
  }
};

// @desc    Ultra-lightweight unread notification count for background polling (~40 bytes)
// @route   GET /api/notifications/unread-count
// @access  Private
const getUnreadCount = async (req, res) => {
  try {
    const userId = extractUserId(req);
    if (!userId || !pool) {
      return res.status(200).json({ success: true, unreadCount: 0, latestCreatedAt: null });
    }

    const { rows } = await pool.query(`
      SELECT COUNT(*) FILTER (WHERE "isRead" = false)::int AS "unreadCount",
             MAX("createdAt") AS "latestCreatedAt"
      FROM notifications
      WHERE "userId"::text = $1::text
    `, [String(userId)]);

    return res.status(200).json({
      success: true,
      unreadCount: Number(rows[0]?.unreadCount) || 0,
      latestCreatedAt: rows[0]?.latestCreatedAt || null
    });
  } catch (err) {
    console.error('Error fetching unread notification count:', err?.message || err);
    return res.status(200).json({ success: true, unreadCount: 0, latestCreatedAt: null });
  }
};

// @desc    Mark a single notification as read (or toggle unread via body.isRead)
// @route   PUT /api/notifications/:id/read
// @access  Private
const markNotificationRead = async (req, res) => {
  try {
    const userId = extractUserId(req);
    const { id } = req.params;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const nextIsRead = req.body && typeof req.body.isRead === 'boolean' ? req.body.isRead : true;

    await pool.query(`
      UPDATE notifications 
      SET "isRead" = $1 
      WHERE id = $2 AND "userId"::text = $3::text
    `, [nextIsRead, id, String(userId)]);

    return res.status(200).json({
      success: true,
      isRead: nextIsRead,
      message: nextIsRead ? 'Notification marked as read' : 'Notification marked as unread'
    });
  } catch (err) {
    return res.status(500).json({ message: 'Error updating notification', error: err.message });
  }
};

// @desc    Mark all notifications as read
// @route   PUT /api/notifications/read-all
// @access  Private
const markAllRead = async (req, res) => {
  try {
    const userId = extractUserId(req);
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    await pool.query(`
      UPDATE notifications 
      SET "isRead" = true 
      WHERE "userId"::text = $1::text
    `, [String(userId)]);

    return res.status(200).json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    return res.status(500).json({ message: 'Error marking all notifications read', error: err.message });
  }
};

// @desc    Dismiss / Delete notification
// @route   DELETE /api/notifications/:id
// @access  Private
const dismissNotification = async (req, res) => {
  try {
    const userId = extractUserId(req);
    const { id } = req.params;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    await pool.query(`
      DELETE FROM notifications 
      WHERE id = $1 AND "userId"::text = $2::text
    `, [id, String(userId)]);

    return res.status(200).json({ success: true, message: 'Notification dismissed' });
  } catch (err) {
    return res.status(500).json({ message: 'Error dismissing notification', error: err.message });
  }
};

module.exports = {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllRead,
  dismissNotification,
  createNotificationInternal
};
