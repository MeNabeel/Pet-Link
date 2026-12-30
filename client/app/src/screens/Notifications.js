import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  FlatList,
  RefreshControl,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  UIButton,
  SkeletonBox,
  ScreenHeader,
  FeedbackBanner,
  StatusStateCard,
  useUITheme,
} from '../components/ui';

export default function Notifications({ user, onBack, onUnreadChange }) {
  const { tokens } = useUITheme();
  const [items, setItems] = useState([]);
  const [tab, setTab] = useState('all'); // all | unread | read
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [actionError, setActionError] = useState('');

  const userId = user?._id || user?.id;

  const authHeaders = useCallback(() => {
    const h = { 'Content-Type': 'application/json' };
    if (userId) h['x-requester-id'] = String(userId);
    if (user?.token) h.Authorization = `Bearer ${user.token}`;
    return h;
  }, [userId, user?.token]);

  const syncUnread = useCallback(
    (list) => {
      if (onUnreadChange) {
        onUnreadChange(list.filter((n) => !n.isRead && !n.read).length);
      }
    },
    [onUnreadChange]
  );

  const fetchNotifications = useCallback(
    async (isRefresh = false) => {
      if (!userId) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setFetchError('');

      try {
        const res = await fetch(`${API_URL}/api/notifications`, {
          headers: authHeaders(),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || `Could not load notifications (HTTP ${res.status}).`);
        }
        const data = await res.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.notifications) ? data.notifications : [];
        setItems(list);
        syncUnread(list);
      } catch (err) {
        setFetchError(err.message || 'Unable to load notifications. Check your connection.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId, authHeaders, syncUnread]
  );

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markRead = async (notif) => {
    const id = notif.id || notif._id;
    if (!id || notif.isRead || notif.read) return;

    const prevItems = items;
    const nextItems = prevItems.map((n) =>
      String(n.id || n._id) === String(id) ? { ...n, isRead: true, read: true } : n
    );
    setItems(nextItems);
    syncUnread(nextItems);
    setActionError('');

    try {
      const res = await fetch(`${API_URL}/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ isRead: true }),
      });
      if (!res.ok) {
        throw new Error('Could not mark notification as read.');
      }
    } catch (err) {
      setItems(prevItems);
      syncUnread(prevItems);
      setActionError(err.message || 'Failed to update notification status.');
    }
  };

  const markAllRead = async () => {
    if (!userId) return;
    const prevItems = items;
    const nextItems = prevItems.map((n) => ({ ...n, isRead: true, read: true }));
    setItems(nextItems);
    syncUnread(nextItems);
    setActionError('');

    try {
      const res = await fetch(`${API_URL}/api/notifications/read-all`, {
        method: 'PUT',
        headers: authHeaders(),
      });
      if (!res.ok) {
        throw new Error('Could not mark all notifications as read.');
      }
    } catch (err) {
      setItems(prevItems);
      syncUnread(prevItems);
      setActionError(err.message || 'Failed to mark all notifications as read.');
    }
  };

  const deleteNotif = async (id) => {
    if (!id) return;
    const prevItems = items;
    const nextItems = prevItems.filter((n) => String(n.id || n._id) !== String(id));
    setItems(nextItems);
    syncUnread(nextItems);
    setActionError('');

    try {
      const res = await fetch(`${API_URL}/api/notifications/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) {
        throw new Error('Could not delete notification.');
      }
    } catch (err) {
      setItems(prevItems);
      syncUnread(prevItems);
      setActionError(err.message || 'Failed to remove notification.');
    }
  };

  const unreadCount = items.filter((n) => !n.isRead && !n.read).length;
  const filtered = items.filter((n) => {
    const isRead = Boolean(n.isRead || n.read);
    if (tab === 'unread') return !isRead;
    if (tab === 'read') return isRead;
    return true;
  });

  return (
    <Box flex={1} bg="bg">
      <ScreenHeader
        title="Notifications"
        subtitle={`${unreadCount} unread update${unreadCount === 1 ? '' : 's'}`}
        onBack={onBack}
        rightElement={
          unreadCount > 0 ? (
            <UIButton title="Mark all" size="sm" action="outline" leftIcon="check-circle" onPress={markAllRead} />
          ) : null
        }
      />

      <Box px="lg" py="sm" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <HStack space="sm">
          {[
            { key: 'all', label: `All (${items.length})` },
            { key: 'unread', label: `Unread (${unreadCount})` },
            { key: 'read', label: `Read (${items.length - unreadCount})` },
          ].map((t) => {
            const active = tab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[
                  styles.tabPill,
                  { backgroundColor: active ? tokens.primary : tokens.surfaceSubtle },
                ]}
                onPress={() => setTab(t.key)}
              >
                <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>{t.label}</UIText>
              </TouchableOpacity>
            );
          })}
        </HStack>
      </Box>

      {actionError ? (
        <FeedbackBanner
          type="error"
          text={actionError}
          onDismiss={() => setActionError('')}
          style={{ marginHorizontal: 16, marginTop: 10 }}
        />
      ) : null}

      {loading ? (
        <VStack space="md" style={{ padding: 16 }}>
          {[1, 2, 3].map((k) => (
            <Card key={k} p="md">
              <SkeletonBox width="50%" height={14} />
              <SkeletonBox width="90%" height={12} style={{ marginTop: 8 }} />
            </Card>
          ))}
        </VStack>
      ) : fetchError && items.length === 0 ? (
        <Box p="lg">
          <StatusStateCard
            icon="wifi-off"
            tone="danger"
            title="Could Not Load Notifications"
            description={fetchError}
            actionLabel="Try Again"
            actionIcon="refresh-cw"
            onAction={() => fetchNotifications(false)}
          />
        </Box>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item, idx) => String(item.id || item._id || idx)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchNotifications(true)}
              tintColor={tokens.primary}
            />
          }
          ListEmptyComponent={
            <StatusStateCard
              icon="bell-off"
              title="You’re all caught up"
              description="Shelter care logs, road pickup checkpoints, and store order updates appear here."
              style={{ marginTop: 24 }}
            />
          }
          renderItem={({ item }) => {
            const isRead = Boolean(item.isRead || item.read);
            const id = item.id || item._id;
            return (
              <TouchableOpacity activeOpacity={0.85} onPress={() => markRead(item)}>
                <Card
                  p="md"
                  style={{
                    backgroundColor: !isRead ? tokens.primarySoft : tokens.surface,
                    borderColor: !isRead ? tokens.primaryBorder : tokens.border,
                  }}
                >
                  <HStack space="sm" align="flex-start">
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: isRead ? tokens.borderStrong : tokens.primary },
                      ]}
                    />
                    <View style={{ flex: 1 }}>
                      <Heading size="xs">{item.title || 'PetLink Alert'}</Heading>
                      <UIText size="xs" tone="secondary" style={{ marginTop: 3 }}>
                        {item.message || item.body}
                      </UIText>
                      <UIText size="2xs" tone="muted" style={{ marginTop: 5 }}>
                        {item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Just now'}
                      </UIText>
                    </View>
                    <TouchableOpacity
                      style={{ padding: 4 }}
                      onPress={() => deleteNotif(id)}
                      accessibilityLabel="Delete notification"
                    >
                      <Feather name="trash-2" size={15} color={tokens.textMuted} />
                    </TouchableOpacity>
                  </HStack>
                </Card>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </Box>
  );
}

const styles = StyleSheet.create({
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
  },
  list: {
    padding: 16,
    gap: 10,
    flexGrow: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
  },
});
