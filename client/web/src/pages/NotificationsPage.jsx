import API_URL from '@/config';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  Check,
  MailOpen,
  Trash2,
  RefreshCw,
  Search,
  Building2,
  Utensils,
  Truck,
  Star,
  MessageSquare,
  ShoppingBag,
  Clock,
  ArrowRight
} from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import './NotificationsPage.css';

const formatTimeAgo = (iso) => {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Recently';
  const diffMins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs} hr ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
};

const getNotifMeta = (type) => {
  const t = (type || '').toLowerCase();
  if (t.includes('care')) return { cls: 'care', label: 'Pet Care', Icon: Utensils, target: 'shelter-stays' };
  if (t.includes('track')) return { cls: 'tracking', label: 'Pickup / Road', Icon: Truck, target: 'shelter-stays' };
  if (t.includes('review')) return { cls: 'review', label: 'Review', Icon: Star, target: 'shelter-stays' };
  if (t.includes('shelter')) return { cls: 'shelter', label: 'Shelter', Icon: Building2, target: 'shelter-stays' };
  if (t.includes('message') || t.includes('chat')) return { cls: 'message', label: 'Message', Icon: MessageSquare, target: 'chat' };
  if (t.includes('order') || t.includes('payment')) return { cls: 'order', label: 'Order', Icon: ShoppingBag, target: 'profile' };
  return { cls: 'general', label: type || 'General', Icon: Bell, target: null };
};

export default function NotificationsPage({
  user,
  notifications = [],
  setNotifications,
  onRefreshNotifications,
  onNavigateTarget
}) {
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread' | 'read'
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const userId = user?._id || user?.id;
  const authHeaders = {
    'Content-Type': 'application/json',
    'x-requester-id': userId || '',
    'Authorization': `Bearer ${user?.token || localStorage.getItem('token') || ''}`
  };

  const handleRefresh = async () => {
    if (!userId) return;
    setLoading(true);
    try {
      if (onRefreshNotifications) {
        await onRefreshNotifications();
      } else {
        const res = await fetch(`${API_URL}/api/notifications`, { headers: authHeaders });
        const data = await res.json();
        if (data?.success && Array.isArray(data.notifications) && setNotifications) {
          setNotifications(data.notifications);
        }
      }
    } catch (err) {
      console.error('Error refreshing notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleRefresh();
  }, [userId]);

  const unreadCount = useMemo(
    () => notifications.filter(n => !n.isRead).length,
    [notifications]
  );

  const readCount = useMemo(
    () => notifications.filter(n => Boolean(n.isRead)).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (filterTab === 'unread' && n.isRead) return false;
      if (filterTab === 'read' && !n.isRead) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchesTitle = (n.title || '').toLowerCase().includes(q);
        const matchesMsg = (n.message || '').toLowerCase().includes(q);
        const matchesType = (n.type || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesMsg && !matchesType) return false;
      }
      return true;
    });
  }, [notifications, filterTab, searchTerm]);

  const handleToggleRead = async (notif, nextIsRead) => {
    if (!notif?.id) return;
    if (setNotifications) {
      setNotifications(prev => prev.map(n => (n.id === notif.id ? { ...n, isRead: nextIsRead } : n)));
    }
    try {
      await fetch(`${API_URL}/api/notifications/${notif.id}/read`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ isRead: nextIsRead })
      });
    } catch (err) {
      console.error('Error updating notification status:', err);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    if (setNotifications) {
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    }
    try {
      await fetch(`${API_URL}/api/notifications/read-all`, {
        method: 'PUT',
        headers: authHeaders
      });
    } catch (err) {
      console.error('Error marking all notifications as read:', err);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDeleteNotification = async (e, notifId) => {
    e.stopPropagation();
    if (setNotifications) {
      setNotifications(prev => prev.filter(n => n.id !== notifId));
    }
    try {
      await fetch(`${API_URL}/api/notifications/${notifId}`, {
        method: 'DELETE',
        headers: authHeaders
      });
    } catch (err) {
      console.error('Error dismissing notification:', err);
    }
  };

  return (
    <div className="notif-page-shell fade-in">
      {/* Top Dark Header + Filter Toolbar */}
      <div className="notif-page-header-card">
        <div className="notif-header-top">
          <div className="notif-title-group">
            <div className="notif-title-icon">
              <Bell size={18} />
            </div>
            <div>
              <h2 className="notif-page-title">Notifications Center</h2>
              <p className="notif-page-stats">
                {notifications.length} Total • {unreadCount} Unread • {readCount} Read
              </p>
            </div>
          </div>

          <div className="notif-header-actions">
            <button
              type="button"
              className="notif-action-btn primary"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || markingAll}
            >
              <CheckCheck size={15} />
              <span>{markingAll ? 'Marking...' : 'Mark All Read'}</span>
            </button>

            <button
              type="button"
              className="notif-action-btn"
              onClick={handleRefresh}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="notif-toolbar-row">
          <div className="notif-filter-tabs" role="tablist" aria-label="Filter notifications">
            <button
              type="button"
              role="tab"
              aria-selected={filterTab === 'all'}
              className={`notif-filter-tab ${filterTab === 'all' ? 'active' : ''}`}
              onClick={() => setFilterTab('all')}
            >
              <span>All</span>
              <span className="notif-tab-count">{notifications.length}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterTab === 'unread'}
              className={`notif-filter-tab ${filterTab === 'unread' ? 'active' : ''}`}
              onClick={() => setFilterTab('unread')}
            >
              <span>Unread</span>
              <span className="notif-tab-count unread">{unreadCount}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filterTab === 'read'}
              className={`notif-filter-tab ${filterTab === 'read' ? 'active' : ''}`}
              onClick={() => setFilterTab('read')}
            >
              <span>Read</span>
              <span className="notif-tab-count">{readCount}</span>
            </button>
          </div>

          <div className="notif-search-wrap">
            <Search size={14} className="notif-search-icon" />
            <input
              type="text"
              className="notif-search-input"
              placeholder="Search notifications..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Scrollable Notification Feed */}
      <div className="notif-list-container">
        {loading && notifications.length === 0 ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="notif-card" style={{ cursor: 'default' }}>
              <div className="notif-card-left">
                <Skeleton width="38px" height="38px" style={{ borderRadius: '11px', flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <Skeleton width="180px" height="14px" style={{ marginBottom: '7px' }} />
                  <Skeleton width="90%" height="12px" style={{ marginBottom: '6px' }} />
                  <Skeleton width="100px" height="10px" />
                </div>
              </div>
            </div>
          ))
        ) : filteredNotifications.length === 0 ? (
          <div className="petlink-empty-state">
            <div className="petlink-empty-icon-badge">
              <BellOff size={26} />
            </div>
            <h4>
              {searchTerm.trim()
                ? 'No matching notifications'
                : filterTab === 'unread'
                  ? "You're all caught up!"
                  : filterTab === 'read'
                    ? 'No read notifications yet'
                    : 'No notifications yet'}
            </h4>
            <p>
              {searchTerm.trim()
                ? `No notifications found matching "${searchTerm}".`
                : filterTab === 'unread'
                  ? 'All of your notifications have been read.'
                  : 'Shelter bookings, pet meal & pickup updates, messages, and order alerts will appear here.'}
            </p>
            {(searchTerm.trim() || filterTab !== 'all') && (
              <button
                type="button"
                className="empty-reset-btn"
                onClick={() => {
                  setSearchTerm('');
                  setFilterTab('all');
                }}
              >
                Show All Notifications
              </button>
            )}
          </div>
        ) : (
          filteredNotifications.map((notif) => {
            const meta = getNotifMeta(notif.type);
            const IconComp = meta.Icon;
            const isUnread = !notif.isRead;

            return (
              <div
                key={notif.id}
                className={`notif-card ${isUnread ? 'unread' : 'read'}`}
                onClick={() => {
                  if (isUnread) handleToggleRead(notif, true);
                }}
              >
                <div className="notif-card-left">
                  <div className={`notif-cat-icon ${meta.cls}`}>
                    <IconComp size={17} />
                  </div>
                  <div className="notif-card-body">
                    <div className="notif-card-title-row">
                      {isUnread && <span className="notif-unread-dot" title="Unread" />}
                      <h4 className="notif-card-title">{notif.title || 'Notification'}</h4>
                      <span className="notif-type-badge">{meta.label}</span>
                    </div>
                    <p className="notif-card-msg">{notif.message}</p>
                    <div className="notif-card-meta-row">
                      <span>
                        <Clock size={11} style={{ verticalAlign: '-1px', marginRight: '4px' }} />
                        {formatTimeAgo(notif.createdAt)}
                      </span>
                      <span>• {isUnread ? 'Unread' : 'Read'}</span>
                      {meta.target && onNavigateTarget && (
                        <button
                          type="button"
                          className="notif-jump-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isUnread) handleToggleRead(notif, true);
                            onNavigateTarget(meta.target);
                          }}
                        >
                          <span>
                            {meta.target === 'shelter-stays'
                              ? 'Open Sheltered Pet Tracker'
                              : meta.target === 'chat'
                                ? 'Open Messages'
                                : 'View Orders'}
                          </span>
                          <ArrowRight size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="notif-card-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="notif-row-btn"
                    onClick={() => handleToggleRead(notif, isUnread)}
                    title={isUnread ? 'Mark as read' : 'Mark as unread'}
                  >
                    {isUnread ? <Check size={13} /> : <MailOpen size={13} />}
                    <span>{isUnread ? 'Mark Read' : 'Mark Unread'}</span>
                  </button>
                  <button
                    type="button"
                    className="notif-row-btn danger"
                    onClick={(e) => handleDeleteNotification(e, notif.id)}
                    title="Delete notification"
                    aria-label="Delete notification"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
