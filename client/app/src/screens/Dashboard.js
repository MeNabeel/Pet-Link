import API_URL from '../config';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Image,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Modal,
} from 'react-native';
import { Feather, FontAwesome5 } from '@expo/vector-icons';
import UserAvatar from '../components/UserAvatar';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  Divider,
  UIButton,
  SkeletonBox,
  FeedbackBanner,
  useUITheme,
} from '../components/ui';

function parseDateSafe(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatRelativeTime(iso) {
  const d = parseDateSafe(iso);
  if (!d) return 'Recent';
  const diffMs = Date.now() - d.getTime();
  if (diffMs < 60000) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

export default function Dashboard({ user, onLogout, onNavigate }) {
  const { tokens } = useUITheme();
  const [pets, setPets] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [allActivityOpen, setAllActivityOpen] = useState(false);

  const userId = user?._id || user?.id;

  const authHeaders = useCallback(() => {
    const h = {};
    if (userId) h['x-requester-id'] = userId;
    if (user?.token) h.Authorization = `Bearer ${user.token}`;
    return h;
  }, [userId, user?.token]);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (!userId) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setFetchError('');

    try {
      const headers = authHeaders();
      const [petsRes, productsRes, ordersRes, bookingsRes, notifRes] = await Promise.all([
        fetch(`${API_URL}/api/pets/owner/${userId}`, { headers }).catch(() => null),
        fetch(`${API_URL}/api/products?status=Published&visibility=Public`).catch(() => null),
        fetch(
          `${API_URL}/api/checkout/orders/user${user?.email ? `?email=${encodeURIComponent(user.email)}` : ''}`,
          { headers }
        ).catch(() => null),
        fetch(`${API_URL}/api/shelter/user/bookings`, { headers }).catch(() => null),
        fetch(`${API_URL}/api/notifications`, { headers }).catch(() => null),
      ]);

      if (!petsRes && !productsRes && !ordersRes && !bookingsRes) {
        setFetchError('Could not connect to PetLink servers. Pull down or tap Retry to refresh.');
      }

      if (petsRes && petsRes.ok) {
        const d = await petsRes.json();
        if (Array.isArray(d)) setPets(d);
      }
      if (productsRes && productsRes.ok) {
        const d = await productsRes.json();
        if (Array.isArray(d)) setProducts(d);
      }
      if (ordersRes && ordersRes.ok) {
        const d = await ordersRes.json();
        const list = Array.isArray(d?.orders) ? d.orders : (Array.isArray(d) ? d : []);
        setOrders(list);
      }
      if (bookingsRes && bookingsRes.ok) {
        const d = await bookingsRes.json();
        setBookings(Array.isArray(d) ? d : []);
      }
      if (notifRes && notifRes.ok) {
        const d = await notifRes.json();
        setNotifications(Array.isArray(d) ? d : (d?.notifications || []));
      }
    } catch (err) {
      console.log('Dashboard load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId, user?.email, authHeaders]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Strict upcoming vaccination logic: ONLY show future/today dates (>= start of today). Hide if none.
  const upcomingVaccine = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const candidates = [];
    pets.forEach((pet) => {
      const checkDate = (rawDate, vaccineLabel) => {
        const d = parseDateSafe(rawDate);
        if (!d) return;
        const dayOnly = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        if (dayOnly.getTime() >= todayStart.getTime()) {
          const daysAway = Math.round((dayOnly.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
          candidates.push({
            petName: pet.name,
            vaccineLabel: vaccineLabel || 'next booster',
            dateObj: dayOnly,
            daysAway,
          });
        }
      };

      if (pet.nextVaccinationDate) {
        checkDate(pet.nextVaccinationDate, 'next booster');
      }
      if (Array.isArray(pet.vaccinations)) {
        pet.vaccinations.forEach((v) => {
          if (v?.nextDueDate) checkDate(v.nextDueDate, v.vaccineName || 'booster');
        });
      }
    });

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
    return candidates[0];
  }, [pets]);

  // Build genuine chronological dynamic Recent Activity across orders, shelter stays, notifications & pets
  const allActivities = useMemo(() => {
    const events = [];

    orders.forEach((ord) => {
      const ts = parseDateSafe(ord.updatedAt || ord.createdAt)?.getTime() || 0;
      const amt = Number(ord.amount || ord.totalAmount || 0);
      const code = String(ord.orderReference || ord.id || '').slice(-6).toUpperCase();
      events.push({
        id: `ord-${ord.id || ord._id || ts}`,
        icon: 'shopping-bag',
        tone: 'primary',
        title: `Store Order #${code} (${ord.orderStatus || ord.status || 'Placed'})`,
        subtitle: `PKR ${amt.toLocaleString()} • ${String(ord.paymentMethod || 'COD').toUpperCase()}`,
        timeLabel: formatRelativeTime(ord.updatedAt || ord.createdAt),
        ts,
      });
    });

    bookings.forEach((b) => {
      const ts = parseDateSafe(b.updatedAt || b.createdAt)?.getTime() || 0;
      events.push({
        id: `stay-${b.id || ts}`,
        icon: 'home',
        tone: 'success',
        title: `Shelter Stay for ${b.petName || 'Pet'} (${b.status || 'Pending'})`,
        subtitle: `${b.shelterName || 'Verified Shelter'} • PKR ${Number(b.totalAmount || 0).toLocaleString()}`,
        timeLabel: formatRelativeTime(b.updatedAt || b.createdAt),
        ts,
      });
    });

    notifications.forEach((n) => {
      const ts = parseDateSafe(n.createdAt)?.getTime() || 0;
      events.push({
        id: `notif-${n.id || n._id || ts}`,
        icon: 'bell',
        tone: 'warning',
        title: n.title || 'Account Notification',
        subtitle: n.message || n.body || '',
        timeLabel: formatRelativeTime(n.createdAt),
        ts,
      });
    });

    pets.forEach((pet) => {
      const ts = parseDateSafe(pet.updatedAt || pet.createdAt)?.getTime() || 0;
      let title = `Updated ${pet.name}'s profile`;
      let icon = 'heart';
      let tone = 'primary';

      if (pet.activeStatus === 'IN_SHELTER') {
        title = `${pet.name} checked into boarding shelter`;
        icon = 'home';
        tone = 'warning';
      } else if (pet.activeStatus === 'FOR_SALE') {
        title = `Listed ${pet.name} for Sale on Marketplace`;
        icon = 'tag';
      } else if (pet.activeStatus === 'FOR_ADOPTION') {
        title = `Listed ${pet.name} for Adoption on Marketplace`;
        icon = 'heart';
        tone = 'success';
      } else if (pet.isVaccinated) {
        title = `Vaccination records saved for ${pet.name}`;
        icon = 'shield';
        tone = 'success';
      }

      events.push({
        id: `pet-${pet._id || pet.id || ts}`,
        icon,
        tone,
        title,
        subtitle: `${pet.breed || pet.species || 'Companion'}`,
        timeLabel: formatRelativeTime(pet.updatedAt || pet.createdAt),
        ts,
      });
    });

    events.sort((a, b) => b.ts - a.ts);
    return events;
  }, [orders, bookings, notifications, pets]);

  if (!user) return null;

  const recProducts = products.slice(0, 6);
  const topTwoActivities = allActivities.slice(0, 2);

  const quickActions = [
    {
      title: 'Marketplace',
      sub: 'Adopt or buy pets',
      icon: 'heart',
      color: tokens.primary,
      bg: tokens.primarySoft,
      onPress: () => onNavigate && onNavigate('store', 'pets'),
    },
    {
      title: 'Nearby Vets',
      sub: 'Live GPS clinics',
      icon: 'activity',
      color: tokens.danger,
      bg: tokens.dangerSoft,
      onPress: () => onNavigate && onNavigate('findClinics'),
    },
    {
      title: 'Shelters',
      sub: 'Safe pet boarding',
      icon: 'home',
      color: tokens.success,
      bg: tokens.successSoft,
      onPress: () => onNavigate && onNavigate('findShelters'),
    },
    {
      title: 'Pet Store',
      sub: 'Food & essentials',
      icon: 'shopping-bag',
      color: tokens.purple,
      bg: tokens.purpleSoft,
      onPress: () => onNavigate && onNavigate('store', 'products'),
    },
  ];

  const renderActivityRow = (act, idx, totalLen) => {
    const iconBg =
      act.tone === 'success'
        ? tokens.successSoft
        : act.tone === 'warning'
        ? tokens.warningSoft
        : tokens.primarySoft;
    const iconColor =
      act.tone === 'success'
        ? tokens.success
        : act.tone === 'warning'
        ? tokens.warning
        : tokens.primary;

    return (
      <View key={act.id}>
        <HStack space="md" align="center" style={{ paddingVertical: 6 }}>
          <Box
            rounded="md"
            style={{
              width: 34,
              height: 34,
              backgroundColor: iconBg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name={act.icon} size={15} color={iconColor} />
          </Box>
          <View style={{ flex: 1 }}>
            <UIText size="xs" bold numberOfLines={2}>{act.title}</UIText>
            {act.subtitle ? (
              <UIText size="2xs" tone="muted" numberOfLines={1} style={{ marginTop: 2 }}>
                {act.subtitle}
              </UIText>
            ) : null}
          </View>
          <UIText size="2xs" tone="muted">{act.timeLabel}</UIText>
        </HStack>
        {idx < totalLen - 1 ? <Divider style={{ marginVertical: 4 }} /> : null}
      </View>
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => loadDashboard(true)} tintColor={tokens.primary} />
      }
    >
      <VStack space="lg">
        {/* 1. Greeting Header */}
        <HStack justify="space-between" align="center">
          <HStack space="md" align="center" style={{ flex: 1 }}>
            <View style={styles.avatarWrap}>
              <UserAvatar src={user.profilePic} name={user.name} email={user.email} size={46} />
              <View style={[styles.onlineDot, { borderColor: tokens.bg }]} />
            </View>
            <View style={{ flex: 1 }}>
              <UIText size="xs" tone="muted">Welcome back,</UIText>
              <Heading size="lg" numberOfLines={1}>{user.name}</Heading>
            </View>
          </HStack>
          <Badge label={`${pets.length} Pet${pets.length === 1 ? '' : 's'}`} action="info" icon="heart" />
        </HStack>

        {fetchError ? (
          <VStack space="xs">
            <FeedbackBanner type="error" text={fetchError} />
            <UIButton title="Retry Loading" size="sm" action="outline" leftIcon="refresh-cw" onPress={() => loadDashboard(false)} />
          </VStack>
        ) : null}

        {/* 2. My Companions Blue Hero Card */}
        <View style={[styles.petsHeroCard, { backgroundColor: tokens.heroBg }]}>
          <View style={styles.heroOrb} />
          <HStack justify="space-between" align="center" style={{ marginBottom: 14, zIndex: 2 }}>
            <HStack space="sm" align="center">
              <FontAwesome5 name="paw" size={15} color="#FFFFFF" />
              <Heading size="md" tone="inverse">My Companions</Heading>
            </HStack>
            <TouchableOpacity
              style={styles.heroPillBtn}
              onPress={() => onNavigate && onNavigate('mypets', 'list')}
            >
              <UIText size="xs" bold tone="inverse">View All</UIText>
              <Feather name="chevron-right" size={13} color="#FFFFFF" />
            </TouchableOpacity>
          </HStack>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            {loading ? (
              [1, 2, 3].map((k) => (
                <View key={k} style={{ alignItems: 'center', width: 72, gap: 6 }}>
                  <SkeletonBox width={56} height={56} radius={28} style={{ backgroundColor: 'rgba(255,255,255,0.2)' }} />
                  <SkeletonBox width={48} height={10} style={{ backgroundColor: 'rgba(255,255,255,0.2)' }} />
                </View>
              ))
            ) : (
              pets.map((pet) => (
                <TouchableOpacity
                  key={pet._id || pet.id}
                  style={styles.petChip}
                  onPress={() => onNavigate && onNavigate('mypets', 'details', pet._id || pet.id)}
                >
                  <View style={styles.petAvatarFrame}>
                    {pet.image ? (
                      <Image source={{ uri: pet.image }} style={styles.petImg} />
                    ) : (
                      <FontAwesome5 name="paw" size={18} color="#93C5FD" />
                    )}
                    {pet.activeStatus === 'IN_SHELTER' && (
                      <View style={styles.shelterMiniBadge}>
                        <Feather name="home" size={9} color="#FFFFFF" />
                      </View>
                    )}
                  </View>
                  <UIText size="xs" bold tone="inverse" numberOfLines={1} style={{ marginTop: 6 }}>
                    {pet.name}
                  </UIText>
                  <UIText size="2xs" style={{ color: 'rgba(219, 234, 254, 0.85)' }} numberOfLines={1}>
                    {pet.activeStatus === 'IN_SHELTER' ? 'In Shelter' : (pet.breed || pet.species)}
                  </UIText>
                </TouchableOpacity>
              ))
            )}

            <TouchableOpacity
              style={styles.petChip}
              onPress={() => onNavigate && onNavigate('mypets', 'form')}
            >
              <View style={styles.addPetCircle}>
                <Feather name="plus" size={20} color="#FFFFFF" />
              </View>
              <UIText size="xs" bold tone="inverse" style={{ marginTop: 6 }}>Add Pet</UIText>
              <UIText size="2xs" style={{ color: 'rgba(219, 234, 254, 0.85)' }}>New Profile</UIText>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Upcoming Vaccine Reminder — ONLY rendered when a valid future/today date exists */}
        {upcomingVaccine ? (
          <Card p="md" variant="filled" style={{ borderColor: tokens.primaryBorder }}>
            <HStack space="sm" align="center">
              <Box p="sm" rounded="md" bg={tokens.primarySoft}>
                <Feather name="calendar" size={16} color={tokens.primary} />
              </Box>
              <View style={{ flex: 1 }}>
                <UIText size="xs" bold tone="primary">Upcoming Vaccine Reminder</UIText>
                <UIText size="xs" tone="secondary">
                  {upcomingVaccine.petName}’s {upcomingVaccine.vaccineLabel} is due{' '}
                  {upcomingVaccine.daysAway === 0
                    ? 'today'
                    : upcomingVaccine.daysAway === 1
                    ? 'tomorrow'
                    : `on ${upcomingVaccine.dateObj.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                  .
                </UIText>
              </View>
            </HStack>
          </Card>
        ) : null}

        {/* 3. Clean 2-Button-Per-Row Action Matrix */}
        <VStack space="md">
          <HStack space="md">
            {quickActions.slice(0, 2).map((qa) => (
              <TouchableOpacity
                key={qa.title}
                activeOpacity={0.85}
                style={{ flex: 1 }}
                onPress={qa.onPress}
              >
                <Card p="md">
                  <HStack space="sm" align="center">
                    <Box
                      rounded="full"
                      style={{
                        width: 42,
                        height: 42,
                        backgroundColor: qa.bg,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Feather name={qa.icon} size={18} color={qa.color} />
                    </Box>
                    <View style={{ flex: 1 }}>
                      <Heading size="xs" numberOfLines={1}>{qa.title}</Heading>
                      <UIText size="2xs" tone="muted" numberOfLines={1} style={{ marginTop: 1 }}>
                        {qa.sub}
                      </UIText>
                    </View>
                  </HStack>
                </Card>
              </TouchableOpacity>
            ))}
          </HStack>

          <HStack space="md">
            {quickActions.slice(2, 4).map((qa) => (
              <TouchableOpacity
                key={qa.title}
                activeOpacity={0.85}
                style={{ flex: 1 }}
                onPress={qa.onPress}
              >
                <Card p="md">
                  <HStack space="sm" align="center">
                    <Box
                      rounded="full"
                      style={{
                        width: 42,
                        height: 42,
                        backgroundColor: qa.bg,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Feather name={qa.icon} size={18} color={qa.color} />
                    </Box>
                    <View style={{ flex: 1 }}>
                      <Heading size="xs" numberOfLines={1}>{qa.title}</Heading>
                      <UIText size="2xs" tone="muted" numberOfLines={1} style={{ marginTop: 1 }}>
                        {qa.sub}
                      </UIText>
                    </View>
                  </HStack>
                </Card>
              </TouchableOpacity>
            ))}
          </HStack>
        </VStack>

        {/* 4. Recommended Products */}
        <VStack space="sm">
          <HStack justify="space-between" align="center">
            <Heading size="md">Recommended for You</Heading>
            <TouchableOpacity onPress={() => onNavigate && onNavigate('store', 'products')}>
              <UIText size="xs" bold tone="primary">View Store</UIText>
            </TouchableOpacity>
          </HStack>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {loading ? (
              [1, 2, 3].map((k) => (
                <Card key={k} p="sm" style={{ width: 154 }}>
                  <SkeletonBox height={96} radius={10} />
                  <SkeletonBox width="80%" height={12} style={{ marginTop: 8 }} />
                  <SkeletonBox width="50%" height={12} style={{ marginTop: 6 }} />
                </Card>
              ))
            ) : recProducts.length === 0 ? (
              <Card p="md" variant="outline" style={{ width: 260 }}>
                <UIText size="xs" tone="muted">Open the Pet Store to browse food, toys, and accessories.</UIText>
              </Card>
            ) : (
              recProducts.map((product) => {
                const imgUri = (product.images && product.images[0]) || product.image;
                const price = product.salePrice || product.regularPrice || product.price || 0;
                return (
                  <TouchableOpacity
                    key={product._id || product.id}
                    activeOpacity={0.85}
                    onPress={() => onNavigate && onNavigate('store', 'products', product._id || product.id)}
                  >
                    <Card p="sm" style={{ width: 156 }}>
                      {imgUri ? (
                        <Image
                          source={{ uri: imgUri }}
                          style={[styles.recImg, { backgroundColor: tokens.surfaceSubtle }]}
                        />
                      ) : (
                        <Box
                          rounded="md"
                          bg="subtle"
                          style={{ height: 96, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Feather name="package" size={24} color={tokens.textMuted} />
                        </Box>
                      )}
                      <UIText size="xs" semibold numberOfLines={1} style={{ marginTop: 8 }}>
                        {product.name}
                      </UIText>
                      <UIText size="xs" bold tone="primary" style={{ marginTop: 2 }}>
                        PKR {Number(price).toLocaleString()}
                      </UIText>
                    </Card>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </VStack>

        {/* 5. Dynamic Recent Activity (Shows Top 2 Most Recent + View All Button) */}
        <VStack space="sm">
          <HStack justify="space-between" align="center">
            <Heading size="md">Recent Activity</Heading>
            {allActivities.length > 0 && (
              <TouchableOpacity
                style={[styles.viewAllPill, { backgroundColor: tokens.primarySoft }]}
                onPress={() => setAllActivityOpen(true)}
              >
                <UIText size="xs" bold tone="primary">View All ({allActivities.length})</UIText>
              </TouchableOpacity>
            )}
          </HStack>

          <Card p="md">
            {loading ? (
              <VStack space="sm">
                <SkeletonBox height={36} />
                <SkeletonBox height={36} />
              </VStack>
            ) : topTwoActivities.length === 0 ? (
              <UIText size="xs" tone="muted" center style={{ paddingVertical: 10 }}>
                Your recent orders, shelter stays, pet updates, and alerts will appear here.
              </UIText>
            ) : (
              <VStack space="none">
                {topTwoActivities.map((act, idx) => renderActivityRow(act, idx, topTwoActivities.length))}
              </VStack>
            )}
          </Card>
        </VStack>
      </VStack>

      {/* All Recent Activity Modal */}
      <Modal
        visible={allActivityOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAllActivityOpen(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
          <Card p="xl" style={{ width: '100%', maxWidth: 460, maxHeight: '84%' }}>
            <HStack justify="space-between" align="center" style={{ marginBottom: 12 }}>
              <View>
                <Heading size="lg">All Activity</Heading>
                <UIText size="xs" tone="muted">{allActivities.length} recorded actions</UIText>
              </View>
              <TouchableOpacity onPress={() => setAllActivityOpen(false)}>
                <Feather name="x" size={20} color={tokens.textMuted} />
              </TouchableOpacity>
            </HStack>

            <ScrollView showsVerticalScrollIndicator={false}>
              <VStack space="none">
                {allActivities.map((act, idx) => renderActivityRow(act, idx, allActivities.length))}
              </VStack>
            </ScrollView>
          </Card>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  avatarWrap: {
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#16A34A',
    borderWidth: 2,
  },
  petsHeroCard: {
    borderRadius: 22,
    padding: 18,
    position: 'relative',
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    right: -45,
    top: -60,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  heroPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  petChip: {
    alignItems: 'center',
    width: 74,
  },
  petAvatarFrame: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2.5,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  petImg: {
    width: 53,
    height: 53,
    borderRadius: 27,
  },
  shelterMiniBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#D97706',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPetCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  recImg: {
    width: '100%',
    height: 96,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  viewAllPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
});
