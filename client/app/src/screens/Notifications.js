import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet, View, Text, TouchableOpacity, FlatList,
  ActivityIndicator, RefreshControl
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';

export default function Notifications({ user, onBack, onUnreadChange }) {
  const [items, setItems] = useState([]);
  const [tab, setTab] = useState('all'); // all | unread | read
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const userId = user?._id || user?.id;

  const fetchNotifications = useCallback(async (isRefresh = false) => {
    if (!userId) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/notifications/user/${userId}`);
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.notifications || []);
        setItems(list);
        if (onUnreadChange) {
          onUnreadChange(list.filter((n) => !n.isRead && !n.read).length);
        }
      }
    } catch (err) {
      console.log('Mobile notifications load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId, onUnreadChange]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markRead = async (notif) => {
    const id = notif.id || notif._id;
    if (!id || notif.isRead || notif.read) return;
    setItems((prev) => {
      const next = prev.map((n) => ((n.id || n._id) === id ? { ...n, isRead: true, read: true } : n));
      if (onUnreadChange) onUnreadChange(next.filter((n) => !n.isRead && !n.read).length);
      return next;
    });
    try {
      await fetch(`${API_URL}/api/notifications/${id}/read`, { method: 'PUT' });
    } catch (err) {
      console.log('Mark read error:', err);
    }
  };

  const markAllRead = async () => {
    if (!userId) return;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
    if (onUnreadChange) onUnreadChange(0);
    try {
      await fetch(`${API_URL}/api/notifications/user/${userId}/read-all`, { method: 'PUT' });
    } catch (err) {
      console.log('Mark all read error:', err);
    }
  };

  const deleteNotif = async (id) => {
    setItems((prev) => {
      const next = prev.filter((n) => (n.id || n._id) !== id);
      if (onUnreadChange) onUnreadChange(next.filter((n) => !n.isRead && !n.read).length);
      return next;
    });
    try {
      await fetch(`${API_URL}/api/notifications/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.log('Delete notification error:', err);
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
    <View style={styles.container}>
      <View style={styles.topHeader}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Feather name="arrow-left" size={18} color={COLORS.dark} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.sub}>{unreadCount} unread updates</Text>
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity style={styles.markAllBtn} onPress={markAllRead}>
            <Feather name="check-circle" size={13} color={COLORS.primary} />
            <Text style={styles.markAllText}>Mark all</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.tabsRow}>
        {[
          { key: 'all', label: `All (${items.length})` },
          { key: 'unread', label: `Unread (${unreadCount})` },
          { key: 'read', label: `Read (${items.length - unreadCount})` },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tabPill, tab === t.key && styles.tabPillActive]}
            onPress={() => setTab(t.key)}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.emptySub}>Loading notifications...</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item, idx) => String(item.id || item._id || idx)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => fetchNotifications(true)} tintColor={COLORS.primary} />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <View style={styles.emptyIcon}>
                <Feather name="bell-off" size={28} color="#94A3B8" />
              </View>
              <Text style={styles.emptyTitle}>You’re all caught up</Text>
              <Text style={styles.emptySub}>Shelter care logs, pickup checkpoints, and order updates will appear here.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const isRead = Boolean(item.isRead || item.read);
            const id = item.id || item._id;
            return (
              <TouchableOpacity
                style={[styles.card, !isRead && styles.cardUnread]}
                activeOpacity={0.85}
                onPress={() => markRead(item)}
              >
                <View style={[styles.dot, isRead && styles.dotRead]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{item.title || 'PetLink Alert'}</Text>
                  <Text style={styles.cardMsg}>{item.message || item.body}</Text>
                  <Text style={styles.cardTime}>
                    {item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Just now'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.delBtn} onPress={() => deleteNotif(id)}>
                  <Feather name="trash-2" size={15} color="#94A3B8" />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  sub: { fontSize: 12, color: '#64748B', fontWeight: '500' },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  markAllText: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  tabPillActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  tabTextActive: { color: '#FFFFFF' },
  list: { padding: 14, gap: 10, flexGrow: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardUnread: {
    backgroundColor: '#F0F7FF',
    borderColor: '#BFDBFE',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
    marginTop: 6,
  },
  dotRead: { backgroundColor: '#CBD5E1' },
  cardTitle: { fontSize: 13.5, fontWeight: '800', color: '#0F172A', marginBottom: 3 },
  cardMsg: { fontSize: 12.5, color: '#475569', lineHeight: 18 },
  cardTime: { fontSize: 11, color: '#94A3B8', marginTop: 5, fontWeight: '600' },
  delBtn: { padding: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
});
