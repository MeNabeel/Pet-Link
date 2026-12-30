import API_URL from '../config';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Image,
  TouchableOpacity,
  FlatList,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import ShelteredPetsSection from '../components/ShelteredPetsSection';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  UIInput,
  SkeletonBox,
  StatusStateCard,
  useUITheme,
} from '../components/ui';

const CITIES = ['', 'Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Multan'];
const RATE_OPTIONS = [
  { key: 0, label: 'Any Rate' },
  { key: 2000, label: 'Up to 2,000' },
  { key: 4000, label: 'Up to 4,000' },
];

export default function FindShelters({ user, initialTab = 'explore', onNavigate }) {
  const { tokens } = useUITheme();
  const [activeTab, setActiveTab] = useState(initialTab || 'explore'); // 'explore' | 'my_pets'
  const [shelters, setShelters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [pickupOnly, setPickupOnly] = useState(false);
  const [maxRate, setMaxRate] = useState(0);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const fetchShelters = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setFetchError('');
      try {
        let url = `${API_URL}/api/shelter/public/list?`;
        if (cityFilter) url += `city=${encodeURIComponent(cityFilter)}&`;

        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`Could not load shelters (HTTP ${res.status}).`);
        }
        const data = await res.json();
        setShelters(Array.isArray(data) ? data : []);
      } catch (err) {
        setFetchError(err.message || 'Unable to load boarding shelters. Check your connection.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cityFilter]
  );

  useEffect(() => {
    if (activeTab === 'explore') {
      fetchShelters();
    }
  }, [activeTab, fetchShelters]);

  const visibleShelters = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return shelters.filter((s) => {
      if (q) {
        const hay = `${s.name || ''} ${s.city || ''} ${s.address || ''} ${s.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (pickupOnly) {
        const supportsPickup =
          s.providesPickup === true || s.pickupAvailable === true || Number(s.pickupFee || 0) > 0;
        if (!supportsPickup) return false;
      }
      if (maxRate > 0) {
        const rate = Number(s.dailyRate || 0);
        if (rate > maxRate) return false;
      }
      return true;
    });
  }, [shelters, searchTerm, pickupOnly, maxRate]);

  return (
    <Box flex={1} bg="bg">
      {/* Top Bar: Explore Shelters | My Sheltered Pets Segmented Switch */}
      <Box px="lg" py="md" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <VStack space="sm">
          <HStack
            space="xs"
            style={{
              backgroundColor: tokens.surfaceSubtle,
              padding: 4,
              borderRadius: 12,
            }}
          >
            {[
              { id: 'explore', label: 'Explore Shelters', icon: 'search' },
              { id: 'my_pets', label: 'My Sheltered Pets', icon: 'home' },
            ].map((t) => {
              const active = activeTab === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.segBtn, active && { backgroundColor: tokens.primary }]}
                  onPress={() => setActiveTab(t.id)}
                >
                  <Feather name={t.icon} size={13} color={active ? '#FFFFFF' : tokens.textMuted} />
                  <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>
                    {t.label}
                  </UIText>
                </TouchableOpacity>
              );
            })}
          </HStack>

          {activeTab === 'explore' && (
            <>
              <UIInput
                icon="search"
                value={searchTerm}
                onChangeText={setSearchTerm}
                placeholder="Search shelter name or area..."
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {CITIES.map((c) => {
                  const active = cityFilter === c;
                  return (
                    <TouchableOpacity
                      key={c || 'all'}
                      style={[styles.chip, { backgroundColor: active ? tokens.primary : tokens.surfaceSubtle }]}
                      onPress={() => setCityFilter(c)}
                    >
                      <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>
                        {c || 'All Cities'}
                      </UIText>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  style={[styles.chip, { backgroundColor: pickupOnly ? tokens.success : tokens.surfaceSubtle }]}
                  onPress={() => setPickupOnly((v) => !v)}
                >
                  <UIText size="xs" bold tone={pickupOnly ? 'inverse' : 'secondary'}>
                    Home Pickup
                  </UIText>
                </TouchableOpacity>
                {RATE_OPTIONS.map((opt) => {
                  const active = maxRate === opt.key;
                  return (
                    <TouchableOpacity
                      key={String(opt.key)}
                      style={[styles.chip, { backgroundColor: active ? tokens.primarySoft : tokens.surfaceSubtle, borderWidth: active ? 1 : 0, borderColor: tokens.primary }]}
                      onPress={() => setMaxRate(opt.key)}
                    >
                      <UIText size="xs" bold tone={active ? 'primary' : 'secondary'}>
                        {opt.label}
                      </UIText>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          )}
        </VStack>
      </Box>

      {activeTab === 'my_pets' ? (
        <ShelteredPetsSection
          user={user}
          onBrowseShelters={() => setActiveTab('explore')}
        />
      ) : loading ? (
        <VStack space="md" style={{ padding: 16 }}>
          {[1, 2, 3].map((k) => (
            <Card key={k} p="md">
              <HStack space="md">
                <SkeletonBox width={86} height={86} radius={12} />
                <View style={{ flex: 1, gap: 6 }}>
                  <SkeletonBox width="70%" height={15} />
                  <SkeletonBox width="85%" height={12} />
                  <SkeletonBox width="50%" height={12} />
                </View>
              </HStack>
            </Card>
          ))}
        </VStack>
      ) : fetchError && shelters.length === 0 ? (
        <Box p="lg">
          <StatusStateCard
            icon="wifi-off"
            tone="danger"
            title="Could Not Load Shelters"
            description={fetchError}
            actionLabel="Try Again"
            actionIcon="refresh-cw"
            onAction={() => fetchShelters(false)}
          />
        </Box>
      ) : (
        <FlatList
          data={visibleShelters}
          keyExtractor={(item) => String(item.id || item._id)}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => fetchShelters(true)} tintColor={tokens.primary} />
          }
          ListEmptyComponent={
            <StatusStateCard
              icon="home"
              title="No Shelters Found"
              description="Try selecting All Cities, relaxing the daily rate, or clearing your search."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearchTerm('');
                setCityFilter('');
                setPickupOnly(false);
                setMaxRate(0);
              }}
            />
          }
          renderItem={({ item }) => {
            const spacesAvailable = Math.max(0, Number(item.capacity || 0) - Number(item.occupiedSpaces || 0));
            const ratingVal = Number(item.averageRating || item.rating || 0);
            const reviewCount = Number(item.reviewCount || 0);
            return (
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => onNavigate('shelterDetails', item.id || item._id)}
              >
                <Card p="md">
                  <HStack space="md" align="flex-start">
                    <Image
                      source={{
                        uri:
                          item.logo ||
                          'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=320',
                      }}
                      style={[styles.shelterImg, { backgroundColor: tokens.surfaceSubtle }]}
                    />
                    <VStack space="xs" style={{ flex: 1 }}>
                      <HStack justify="space-between" align="center">
                        <Heading size="sm" numberOfLines={1} style={{ flex: 1 }}>
                          {item.name}
                        </Heading>
                        {reviewCount > 0 ? (
                          <Badge label={`${ratingVal.toFixed(1)} (${reviewCount})`} action="warning" icon="star" />
                        ) : (
                          <Badge label="New" action="muted" />
                        )}
                      </HStack>

                      <HStack space="xs" align="center">
                        <Feather name="map-pin" size={12} color={tokens.textMuted} />
                        <UIText size="xs" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
                          {item.address}, {item.city}
                        </UIText>
                      </HStack>

                      <HStack justify="space-between" align="center" style={{ marginTop: 4 }}>
                        <Badge
                          label={`${spacesAvailable}/${item.capacity || 0} spaces`}
                          action={spacesAvailable > 0 ? 'success' : 'error'}
                        />
                        <UIText size="sm" bold tone="primary">
                          PKR {Number(item.dailyRate || 0).toLocaleString()}/day
                        </UIText>
                      </HStack>
                    </VStack>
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
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
  },
  shelterImg: {
    width: 86,
    height: 86,
    borderRadius: 14,
  },
});
