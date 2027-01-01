import API_URL from '../config';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  FlatList,
  ScrollView,
  RefreshControl,
  Linking,
  Platform,
} from 'react-native';
import * as Location from 'expo-location';
import { Feather } from '@expo/vector-icons';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  UIButton,
  UIInput,
  SkeletonBox,
  useUITheme,
} from '../components/ui';

const DEFAULT_FALLBACK = {
  city: 'Lahore',
  lat: 31.5204,
  lng: 74.3587,
};

const CITY_COORDS = {
  Lahore: { lat: 31.5204, lng: 74.3587 },
  Karachi: { lat: 24.8607, lng: 67.0011 },
  Islamabad: { lat: 33.6844, lng: 73.0479 },
  Rawalpindi: { lat: 33.5651, lng: 73.0169 },
  Faisalabad: { lat: 31.4504, lng: 73.135 },
  Multan: { lat: 30.1575, lng: 71.5249 },
};

const CITY_OPTIONS = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan'];

const getClinicInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const haversineKm = (lat1, lon1, lat2, lon2) => {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const extractClinicCoords = (clinic) => {
  const lat = Number(
    clinic?.latitude ??
      clinic?.lat ??
      (Array.isArray(clinic?.location?.coordinates) ? clinic.location.coordinates[1] : NaN)
  );
  const lng = Number(
    clinic?.longitude ??
      clinic?.lng ??
      (Array.isArray(clinic?.location?.coordinates) ? clinic.location.coordinates[0] : NaN)
  );
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    return { lat, lng };
  }
  return null;
};

export default function FindClinics({ user, onNavigate }) {
  const { tokens } = useUITheme();
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [exactAreaInput, setExactAreaInput] = useState('');
  const [exactAreaFilter, setExactAreaFilter] = useState('');
  const [emergencyFilter, setEmergencyFilter] = useState(false);

  // Foreground GPS + manual fallback location state
  const [locationState, setLocationState] = useState({
    status: 'detecting', // 'detecting' | 'gps' | 'denied' | 'disabled' | 'unavailable' | 'manual'
    lat: DEFAULT_FALLBACK.lat,
    lng: DEFAULT_FALLBACK.lng,
    label: 'Detecting your location...',
    detail: '',
    canOpenSettings: false,
  });
  const [locating, setLocating] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const detectDeviceLocation = useCallback(async () => {
    setLocating(true);
    setLocationState((prev) => ({
      ...prev,
      status: 'detecting',
      label: 'Detecting device GPS...',
      detail: '',
      canOpenSettings: false,
    }));

    try {
      // Check if device location services are enabled (native platforms)
      if (Platform.OS !== 'web' && typeof Location.hasServicesEnabledAsync === 'function') {
        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) {
          if (!mountedRef.current) return;
          setLocationState({
            status: 'disabled',
            lat: DEFAULT_FALLBACK.lat,
            lng: DEFAULT_FALLBACK.lng,
            label: 'Fallback: Lahore (Default)',
            detail: 'Device GPS is turned off. Enable Location Services or pick a city below.',
            canOpenSettings: true,
          });
          return;
        }
      }

      // Foreground permission only (never background)
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        if (!mountedRef.current) return;
        setLocationState({
          status: 'denied',
          lat: DEFAULT_FALLBACK.lat,
          lng: DEFAULT_FALLBACK.lng,
          label: 'Fallback: Lahore (Default)',
          detail: 'Location permission denied. Enable permission or select a city manually.',
          canOpenSettings: perm.canAskAgain === false && Platform.OS !== 'web',
        });
        return;
      }

      // Race GPS fix against a 10-second timeout so UI never hangs
      const gpsPromise = Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('GPS timeout')), 10000)
      );

      let position = null;
      try {
        position = await Promise.race([gpsPromise, timeoutPromise]);
      } catch (_gpsErr) {
        if (typeof Location.getLastKnownPositionAsync === 'function') {
          position = await Location.getLastKnownPositionAsync().catch(() => null);
        }
      }

      if (
        position &&
        position.coords &&
        Number.isFinite(position.coords.latitude) &&
        Number.isFinite(position.coords.longitude)
      ) {
        if (!mountedRef.current) return;
        setCityFilter('');
        setLocationState({
          status: 'gps',
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          label: 'Live Device GPS Active',
          detail: `Coordinates ${position.coords.latitude.toFixed(3)}, ${position.coords.longitude.toFixed(3)}`,
          canOpenSettings: false,
        });
      } else {
        if (!mountedRef.current) return;
        setLocationState({
          status: 'unavailable',
          lat: DEFAULT_FALLBACK.lat,
          lng: DEFAULT_FALLBACK.lng,
          label: 'Fallback: Lahore (Default)',
          detail: 'Could not lock GPS signal right now. Showing Lahore clinics or pick a city.',
          canOpenSettings: false,
        });
      }
    } catch (_err) {
      if (!mountedRef.current) return;
      setLocationState({
        status: 'unavailable',
        lat: DEFAULT_FALLBACK.lat,
        lng: DEFAULT_FALLBACK.lng,
        label: 'Fallback: Lahore (Default)',
        detail: 'GPS is unavailable on this device. Select a city manually or retry.',
        canOpenSettings: false,
      });
    } finally {
      if (mountedRef.current) setLocating(false);
    }
  }, []);

  useEffect(() => {
    detectDeviceLocation();
  }, [detectDeviceLocation]);

  const handleSelectCity = (city) => {
    if (!city) {
      setCityFilter('');
      setExactAreaFilter('');
      setExactAreaInput('');
      detectDeviceLocation();
      return;
    }
    const preset = CITY_COORDS[city] || DEFAULT_FALLBACK;
    setCityFilter(city);
    setLocationState({
      status: 'manual',
      lat: preset.lat,
      lng: preset.lng,
      label: exactAreaFilter ? `Area: ${exactAreaFilter}, ${city}` : `Manual Location: ${city}`,
      detail: 'Showing clinics around selected area/city.',
      canOpenSettings: false,
    });
  };

  const handleApplyExactArea = () => {
    const trimmed = exactAreaInput.trim();
    if (!trimmed) return;
    setExactAreaFilter(trimmed);
    setLocationState((prev) => ({
      ...prev,
      status: 'manual',
      label: cityFilter ? `Near: ${trimmed}, ${cityFilter}` : `Near: ${trimmed}`,
      detail: 'Searching verified Pakistan veterinary clinics around this area.',
      canOpenSettings: false,
    }));
  };

  const handleClearExactArea = () => {
    setExactAreaFilter('');
    setExactAreaInput('');
    if (cityFilter) {
      const preset = CITY_COORDS[cityFilter] || DEFAULT_FALLBACK;
      setLocationState({
        status: 'manual',
        lat: preset.lat,
        lng: preset.lng,
        label: `Manual Location: ${cityFilter}`,
        detail: 'Showing clinics around selected city center.',
        canOpenSettings: false,
      });
    } else {
      detectDeviceLocation();
    }
  };

  const fetchClinics = useCallback(
    async (isRefresh = false) => {
      if (locationState.status === 'detecting' && !isRefresh) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setFetchError('');

      try {
        let url = `${API_URL}/api/clinics/nearby?lat=${encodeURIComponent(locationState.lat)}&lng=${encodeURIComponent(locationState.lng)}&`;
        if (cityFilter) url += `city=${encodeURIComponent(cityFilter)}&`;
        if (exactAreaFilter) url += `location=${encodeURIComponent(exactAreaFilter)}&`;
        if (emergencyFilter) url += `providesEmergency=true&`;

        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`Unable to fetch nearby clinics (HTTP ${res.status}).`);
        }

        const data = await res.json();
        let list = Array.isArray(data) ? data : data.clinics || [];

        // Enrich/compute accurate Haversine distance when backend omits it
        list = list.map((clinic) => {
          const existingDist = Number(clinic.distance);
          if (Number.isFinite(existingDist) && existingDist >= 0) {
            return { ...clinic, computedDistanceKm: existingDist };
          }
          const coords = extractClinicCoords(clinic);
          const dist = coords
            ? haversineKm(locationState.lat, locationState.lng, coords.lat, coords.lng)
            : null;
          return { ...clinic, computedDistanceKm: dist };
        });

        // Sort nearest first when distances are known
        list.sort((a, b) => {
          const da = Number.isFinite(a.computedDistanceKm) ? a.computedDistanceKm : 99999;
          const db = Number.isFinite(b.computedDistanceKm) ? b.computedDistanceKm : 99999;
          return da - db;
        });

        if (mountedRef.current) setClinics(list);
      } catch (err) {
        console.log('Mobile clinics error:', err);
        if (mountedRef.current) {
          setFetchError(err.message || 'Could not load nearby clinics. Check your internet connection.');
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [locationState.status, locationState.lat, locationState.lng, cityFilter, exactAreaFilter, emergencyFilter]
  );

  const visibleClinics = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return clinics;
    return clinics.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.formattedAddress || c.address || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q)
    );
  }, [clinics, searchTerm]);

  useEffect(() => {
    fetchClinics();
  }, [fetchClinics]);

  const openDirections = (item) => {
    const name = String(item?.name || '').trim();
    const addr = String(item?.formattedAddress || item?.address || '').trim();
    const hasRealAddress =
      addr && !/^(address not available|address available on map|local area, pakistan)$/i.test(addr);

    if (name && hasRealAddress) {
      const dest = /pakistan/i.test(addr) ? `${name}, ${addr}` : `${name}, ${addr}, Pakistan`;
      Linking.openURL(
        `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`
      ).catch(() => {});
      return;
    }

    const coords = extractClinicCoords(item);
    if (coords) {
      Linking.openURL(
        `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`
      ).catch(() => {});
      return;
    }
    const query = encodeURIComponent(`${name} ${addr} Pakistan`.trim());
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`).catch(() => {});
  };

  const openReviews = (item) => {
    const query = encodeURIComponent(`${item.name} veterinary clinic reviews`);
    Linking.openURL(`https://www.google.com/search?q=${query}`).catch(() => {});
  };

  const isFallback =
    locationState.status === 'denied' ||
    locationState.status === 'disabled' ||
    locationState.status === 'unavailable';

  const statusToneBg =
    locationState.status === 'gps'
      ? tokens.successSoft
      : isFallback
      ? tokens.warningSoft
      : tokens.primarySoft;

  const statusToneBorder =
    locationState.status === 'gps'
      ? tokens.successBorder
      : isFallback
      ? tokens.warningBorder
      : tokens.primaryBorder;

  const statusIconColor =
    locationState.status === 'gps'
      ? tokens.success
      : isFallback
      ? tokens.warning
      : tokens.primary;

  const statusTextTone =
    locationState.status === 'gps'
      ? 'success'
      : isFallback
      ? 'warning'
      : 'primary';

  return (
    <Box flex={1} bg="bg">
      <Box px="lg" py="md" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <VStack space="sm">
          <HStack justify="space-between" align="center">
            <Heading size="md">Nearby Veterinary Clinics</Heading>
            <TouchableOpacity
              style={[
                styles.gpsRetryBtn,
                { backgroundColor: tokens.primarySoft, borderColor: tokens.primaryBorder },
              ]}
              onPress={detectDeviceLocation}
              disabled={locating}
            >
              <Feather name="crosshair" size={13} color={tokens.primary} />
              <UIText size="2xs" bold tone="primary">
                {locating ? 'Locating...' : 'Use GPS'}
              </UIText>
            </TouchableOpacity>
          </HStack>

          {/* Transparent Location Status Banner */}
          <Box
            px="md"
            py="sm"
            rounded="md"
            style={{
              backgroundColor: statusToneBg,
              borderWidth: 1,
              borderColor: statusToneBorder,
            }}
          >
            <HStack space="sm" align="center">
              <Feather
                name={locationState.status === 'gps' ? 'navigation' : isFallback ? 'alert-circle' : 'map-pin'}
                size={15}
                color={statusIconColor}
              />
              <VStack space="xs" style={{ flex: 1 }}>
                <UIText size="xs" bold tone={statusTextTone}>
                  {locationState.label}
                </UIText>
                {locationState.detail ? (
                  <UIText size="2xs" tone="secondary">
                    {locationState.detail}
                  </UIText>
                ) : null}
              </VStack>
              {locationState.canOpenSettings ? (
                <TouchableOpacity onPress={() => Linking.openSettings().catch(() => {})}>
                  <UIText size="2xs" bold tone="primary">Settings</UIText>
                </TouchableOpacity>
              ) : null}
            </HStack>
          </Box>

          <UIInput
            icon="search"
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Filter loaded clinics by name..."
          />

          {/* Exact Location / Area Search (Geoapify + Pakistan-locked) */}
          <HStack space="sm" align="center">
            <View style={{ flex: 1 }}>
              <UIInput
                icon="map-pin"
                value={exactAreaInput}
                onChangeText={setExactAreaInput}
                placeholder="Exact area (e.g. Bahria Town, DHA, F-7)"
                returnKeyType="search"
                onSubmitEditing={handleApplyExactArea}
              />
            </View>
            <UIButton
              title="Find"
              size="sm"
              onPress={handleApplyExactArea}
              disabled={!exactAreaInput.trim()}
            />
          </HStack>

          {exactAreaFilter ? (
            <HStack align="center" space="xs">
              <Badge label={`Near: ${exactAreaFilter}`} action="info" icon="map-pin" />
              <TouchableOpacity onPress={handleClearExactArea} accessibilityLabel="Clear exact area">
                <UIText size="xs" bold tone="primary">Clear</UIText>
              </TouchableOpacity>
            </HStack>
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <TouchableOpacity
              style={[
                styles.chip,
                {
                  backgroundColor: !cityFilter ? tokens.primary : tokens.surfaceSubtle,
                },
              ]}
              onPress={() => handleSelectCity('')}
            >
              <UIText size="xs" bold tone={!cityFilter ? 'inverse' : 'secondary'}>
                Near Me
              </UIText>
            </TouchableOpacity>

            {CITY_OPTIONS.map((c) => {
              const active = cityFilter === c;
              return (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.chip,
                    { backgroundColor: active ? tokens.primary : tokens.surfaceSubtle },
                  ]}
                  onPress={() => handleSelectCity(c)}
                >
                  <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>
                    {c}
                  </UIText>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={[
                styles.chip,
                { backgroundColor: emergencyFilter ? tokens.danger : tokens.surfaceSubtle },
              ]}
              onPress={() => setEmergencyFilter((v) => !v)}
            >
              <UIText size="xs" bold tone={emergencyFilter ? 'inverse' : 'secondary'}>
                24/7 Emergency
              </UIText>
            </TouchableOpacity>
          </ScrollView>
        </VStack>
      </Box>

      {loading || locationState.status === 'detecting' ? (
        <VStack space="md" style={{ padding: 16 }}>
          {[1, 2, 3].map((k) => (
            <Card key={k} p="lg">
              <HStack space="md" align="center">
                <SkeletonBox width={46} height={46} radius={12} />
                <View style={{ flex: 1, gap: 6 }}>
                  <SkeletonBox width="70%" height={14} />
                  <SkeletonBox width="90%" height={11} />
                </View>
              </HStack>
            </Card>
          ))}
        </VStack>
      ) : fetchError ? (
        <Box p="lg">
          <Card p="xl" variant="outline">
            <VStack space="sm" align="center">
              <Feather name="wifi-off" size={26} color={tokens.danger} />
              <Heading size="md" center>Connection Issue</Heading>
              <UIText size="sm" tone="muted" center>{fetchError}</UIText>
              <UIButton title="Try Again" size="sm" leftIcon="refresh-cw" onPress={() => fetchClinics(false)} />
            </VStack>
          </Card>
        </Box>
      ) : (
        <FlatList
          data={visibleClinics}
          keyExtractor={(item, idx) => String(item.googlePlaceId || item.id || item._id || idx)}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchClinics(true)}
              tintColor={tokens.primary}
            />
          }
          ListEmptyComponent={
            <Card p="2xl" variant="outline">
              <VStack space="sm" align="center">
                <Feather name="map-pin" size={28} color={tokens.textMuted} />
                <Heading size="md" center>No Clinics Found</Heading>
                <UIText size="sm" tone="muted" center>
                  Try switching cities, disabling the emergency filter, or refreshing GPS.
                </UIText>
                <UIButton
                  title="Reset Filters"
                  size="sm"
                  action="outline"
                  onPress={() => {
                    setSearchTerm('');
                    setEmergencyFilter(false);
                    handleSelectCity('Lahore');
                  }}
                />
              </VStack>
            </Card>
          }
          renderItem={({ item }) => (
            <Card p="lg">
              <VStack space="md">
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    const resolvedId = item.clinicId || item.googlePlaceId || item.placeId || item.id || item._id;
                    if (onNavigate && resolvedId) onNavigate('clinicDetails', String(resolvedId));
                  }}
                >
                  <HStack space="md" align="flex-start">
                    <Box
                      rounded="md"
                      style={{
                        width: 46,
                        height: 46,
                        backgroundColor: item.connected ? tokens.successSoft : tokens.primarySoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <UIText size="md" bold tone={item.connected ? 'success' : 'primary'}>
                        {getClinicInitials(item.name)}
                      </UIText>
                    </Box>
                    <View style={{ flex: 1 }}>
                      <Heading size="sm" numberOfLines={2}>{item.name}</Heading>
                      <HStack space="xs" align="center" wrap style={{ marginTop: 4 }}>
                        {Number.isFinite(item.computedDistanceKm) ? (
                          <Badge
                            label={`${item.computedDistanceKm.toFixed(1)} km away`}
                            action="info"
                          />
                        ) : null}
                        {item.connected ? <Badge label="PetLink Verified" action="success" /> : null}
                        {item.providesEmergency ? <Badge label="24/7 Emergency" action="error" /> : null}
                      </HStack>
                    </View>
                  </HStack>
                </TouchableOpacity>

                <VStack space="xs">
                  <HStack space="xs" align="center">
                    <Feather name="map-pin" size={13} color={tokens.textMuted} />
                    <UIText size="xs" tone="secondary" style={{ flex: 1 }} numberOfLines={2}>
                      {item.formattedAddress || item.address || 'Pakistan'}
                    </UIText>
                  </HStack>
                  {item.phone ? (
                    <HStack space="xs" align="center">
                      <Feather name="phone" size={13} color={tokens.textMuted} />
                      <UIText size="xs" tone="secondary">{item.phone}</UIText>
                    </HStack>
                  ) : null}
                </VStack>

                <HStack space="sm">
                  <UIButton
                    title="Directions"
                    size="sm"
                    leftIcon="navigation"
                    onPress={() => openDirections(item)}
                    style={{ flex: 1 }}
                  />
                  <UIButton
                    title="Google Reviews"
                    size="sm"
                    action="outline"
                    rightIcon="external-link"
                    onPress={() => openReviews(item)}
                    style={{ flex: 1 }}
                  />
                </HStack>
              </VStack>
            </Card>
          )}
        />
      )}
    </Box>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
  },
  gpsRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
});
