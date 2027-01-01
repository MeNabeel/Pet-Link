import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Image,
  TouchableOpacity,
  ScrollView,
  Alert,
  RefreshControl,
  Modal,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { uploadUriToCloudinary } from '../utils/uploadMedia';
import { validateStrongPassword } from '../utils/passwordPolicy';
import {
  loadNotificationPrefs,
  saveNotificationPrefs,
  loadPrivacyPrefs,
  savePrivacyPrefs,
  loadProductWishlist,
  saveProductWishlist,
} from '../utils/storage';
import UserAvatar from '../components/UserAvatar';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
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
  UIInput,
  UISwitch,
  UISwitchRow,
  MenuListItem,
  SkeletonBox,
  ScreenHeader,
  FeedbackBanner,
  StatusStateCard,
  useUITheme,
} from '../components/ui';

const ORDER_STEPS = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];
const ADDRESS_TYPES = ['Home', 'Work', 'Other'];

const DEFAULT_NOTIF_PREFS = {
  shelterCare: true,
  pickupAlerts: true,
  vaccineReminders: true,
  orderTracking: true,
  chatMessages: true,
};

const DEFAULT_PRIVACY_PREFS = {
  showPhoneOnListings: true,
  allowDirectMessages: true,
  showCityPublicly: true,
};

const getOrderStepIndex = (status = '') => {
  const s = String(status).toLowerCase();
  if (s.includes('deliver') || s.includes('complet')) return 3;
  if (s.includes('ship') || s.includes('transit') || s.includes('dispatch')) return 2;
  if (s.includes('confirm') || s.includes('process') || s.includes('paid')) return 1;
  return 0;
};

export default function Profile({
  user,
  initialSubView = 'main',
  onNavigateToSettings,
  onNavigateToMyPets,
  onNavigateToShelteredPets,
  onNavigateToStore,
  onLogout,
  onUpdateUser,
}) {
  const { tokens, isDark, toggleColorMode } = useUITheme();

  // Active subview: 'main' | 'orders' | 'addresses' | 'wishlist' | 'notifications' | 'security' | 'support' | 'about'
  const [subView, setSubView] = useState(initialSubView || 'main');

  useEffect(() => {
    if (initialSubView) setSubView(initialSubView);
  }, [initialSubView]);

  const [refreshing, setRefreshing] = useState(false);
  const [uploadingPic, setUploadingPic] = useState(false);

  // Live dynamic stats & records
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState('');
  const [petsCount, setPetsCount] = useState(0);
  const [orders, setOrders] = useState([]);
  const [staysCount, setStaysCount] = useState(0);

  // Order ID Tracking & Expandable Order Detail State
  const [trackOrderInput, setTrackOrderInput] = useState('');
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState(null);

  // Delete Profile Modal State (with mandatory confirmation checkbox)
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleteConfirmedCheck, setDeleteConfirmedCheck] = useState(false);
  const [deletingProfile, setDeletingProfile] = useState(false);
  const [deleteProfileError, setDeleteProfileError] = useState('');

  // Saved Addresses state (Full CRUD: view, add, edit, delete, set default)
  const [addresses, setAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [addressesError, setAddressesError] = useState('');
  const [addrModalVisible, setAddrModalVisible] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [savingAddr, setSavingAddr] = useState(false);
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    phone: '',
    streetAddress: '',
    apartment: '',
    city: 'Lahore',
    province: 'Punjab',
    postalCode: '',
    addressType: 'Home',
    isDefault: false,
  });

  // Saved Wishlist state (Synced marketplace pets + persisted store products)
  const [loadingWishlist, setLoadingWishlist] = useState(false);
  const [wishlistError, setWishlistError] = useState('');
  const [savedPets, setSavedPets] = useState([]);
  const [savedProducts, setSavedProducts] = useState([]);

  // Persisted Notification & Privacy preferences (AsyncStorage)
  const [notifPrefs, setNotifPrefs] = useState(DEFAULT_NOTIF_PREFS);
  const [privacyPrefs, setPrivacyPrefs] = useState(DEFAULT_PRIVACY_PREFS);

  // Change Password form state (Security subview)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success'|'error', text }

  const userId = user?._id || user?.id;

  const authHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (userId) headers['x-requester-id'] = String(userId);
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;
    return headers;
  }, [userId, user?.token]);

  const showBanner = useCallback((type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  }, []);

  // Hydrate saved Notification & Privacy preferences on mount / user switch
  useEffect(() => {
    let active = true;
    (async () => {
      const [storedNotif, storedPrivacy] = await Promise.all([
        loadNotificationPrefs(userId),
        loadPrivacyPrefs(userId),
      ]);
      if (!active) return;
      if (storedNotif) setNotifPrefs({ ...DEFAULT_NOTIF_PREFS, ...storedNotif });
      if (storedPrivacy) setPrivacyPrefs({ ...DEFAULT_PRIVACY_PREFS, ...storedPrivacy });
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const loadProfileData = useCallback(
    async (isRefresh = false) => {
      if (!userId) return;
      if (isRefresh) setRefreshing(true);
      else setLoadingStats(true);
      setStatsError('');

      try {
        const headers = authHeaders();
        const [petsRes, ordersRes, staysRes] = await Promise.all([
          fetch(`${API_URL}/api/pets/owner/${userId}`, { headers }).catch(() => null),
          fetch(
            `${API_URL}/api/checkout/orders/user${user?.email ? `?email=${encodeURIComponent(user.email)}` : ''}`,
            { headers }
          ).catch(() => null),
          fetch(`${API_URL}/api/shelter/user/bookings`, { headers }).catch(() => null),
        ]);

        if (!petsRes && !ordersRes && !staysRes) {
          setStatsError('Could not refresh account statistics. Check your connection.');
        }

        if (petsRes && petsRes.ok) {
          const petsData = await petsRes.json();
          setPetsCount(Array.isArray(petsData) ? petsData.length : 0);
        }

        if (ordersRes && ordersRes.ok) {
          const ordersData = await ordersRes.json();
          const list = Array.isArray(ordersData?.orders)
            ? ordersData.orders
            : Array.isArray(ordersData)
            ? ordersData
            : [];
          setOrders(list);
        }

        if (staysRes && staysRes.ok) {
          const staysData = await staysRes.json();
          const list = Array.isArray(staysData) ? staysData : staysData?.bookings || [];
          setStaysCount(list.length);
        }
      } catch (err) {
        setStatsError(err.message || 'Could not load account summary.');
      } finally {
        setLoadingStats(false);
        setRefreshing(false);
      }
    },
    [userId, user?.email, authHeaders]
  );

  const loadAddresses = useCallback(async () => {
    if (!userId) return;
    setLoadingAddresses(true);
    setAddressesError('');
    try {
      const res = await fetch(`${API_URL}/api/addresses`, { headers: authHeaders() });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || `Could not load addresses (HTTP ${res.status}).`);
      }
      const data = await res.json();
      setAddresses(Array.isArray(data) ? data : data?.addresses || []);
    } catch (err) {
      setAddressesError(err.message || 'Unable to load saved addresses.');
    } finally {
      setLoadingAddresses(false);
    }
  }, [userId, authHeaders]);

  const loadWishlistData = useCallback(async () => {
    if (!userId) return;
    setLoadingWishlist(true);
    setWishlistError('');
    try {
      const [petWishRes, prodWishRes, cachedProdIds, prodRes] = await Promise.all([
        fetch(`${API_URL}/api/wishlist/owner/${encodeURIComponent(userId)}`, { headers: authHeaders() }).catch(() => null),
        fetch(`${API_URL}/api/wishlist/products/owner/${encodeURIComponent(userId)}`, { headers: authHeaders() }).catch(() => null),
        loadProductWishlist(userId),
        fetch(`${API_URL}/api/products?status=Published&visibility=Public`).catch(() => null),
      ]);

      if (petWishRes && petWishRes.ok) {
        const data = await petWishRes.json();
        setSavedPets(Array.isArray(data?.wishlist) ? data.wishlist : []);
      }

      if (prodWishRes && prodWishRes.ok) {
        const prodWishData = await prodWishRes.json();
        const syncedProducts = Array.isArray(prodWishData?.products) ? prodWishData.products : [];
        const syncedIds = Array.isArray(prodWishData?.productIds)
          ? prodWishData.productIds.map(String)
          : syncedProducts.map((p) => String(p._id || p.id));
        setSavedProducts(syncedProducts);
        saveProductWishlist(userId, syncedIds);
      } else if (prodRes && prodRes.ok && Array.isArray(cachedProdIds) && cachedProdIds.length > 0) {
        const allProds = await prodRes.json();
        const idSet = new Set(cachedProdIds.map(String));
        const matched = (Array.isArray(allProds) ? allProds : []).filter((p) =>
          idSet.has(String(p._id || p.id))
        );
        setSavedProducts(matched);
      } else {
        setSavedProducts([]);
      }

      if (!petWishRes && !prodWishRes && !prodRes) {
        setWishlistError('Unable to sync your saved wishlist right now.');
      }
    } catch (err) {
      setWishlistError(err.message || 'Could not load wishlist.');
    } finally {
      setLoadingWishlist(false);
    }
  }, [userId, authHeaders]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  useEffect(() => {
    if (subView === 'addresses') loadAddresses();
    if (subView === 'wishlist') loadWishlistData();
  }, [subView, loadAddresses, loadWishlistData]);

  if (!user) return null;

  const handleEditPic = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Photo library permission is needed to update your profile photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && onUpdateUser) {
      try {
        setUploadingPic(true);
        const uploadedUrl = await uploadUriToCloudinary(result.assets[0].uri, 'petlink/profiles');
        const res = await onUpdateUser({ ...user, profilePic: uploadedUrl });
        if (res?.ok !== false) {
          showBanner('success', 'Profile photo updated.');
        }
      } catch {
        showBanner('error', 'Failed to upload profile photo.');
      } finally {
        setUploadingPic(false);
      }
    }
  };

  const openAddAddressModal = () => {
    setEditingAddressId(null);
    setAddrForm({
      fullName: user.name || '',
      phone: user.phone || '',
      streetAddress: '',
      apartment: '',
      city: user.city || 'Lahore',
      province: user.province || 'Punjab',
      postalCode: '',
      addressType: 'Home',
      isDefault: addresses.length === 0,
    });
    setAddrModalVisible(true);
  };

  const openEditAddressModal = (addr) => {
    setEditingAddressId(addr.id || addr._id);
    setAddrForm({
      fullName: addr.fullName || '',
      phone: addr.phone || '',
      streetAddress: addr.streetAddress || '',
      apartment: addr.apartment || '',
      city: addr.city || 'Lahore',
      province: addr.province || 'Punjab',
      postalCode: addr.postalCode || '',
      addressType: ADDRESS_TYPES.includes(addr.addressType) ? addr.addressType : 'Home',
      isDefault: Boolean(addr.isDefault),
    });
    setAddrModalVisible(true);
  };

  const handleSaveAddress = async () => {
    if (
      !addrForm.fullName.trim() ||
      !addrForm.phone.trim() ||
      !addrForm.streetAddress.trim() ||
      !addrForm.city.trim()
    ) {
      showBanner('error', 'Please complete Recipient Name, Phone, Street Address, and City.');
      return;
    }
    if (addrForm.phone.replace(/\D/g, '').length < 7) {
      showBanner('error', 'Please enter a valid contact phone number.');
      return;
    }

    setSavingAddr(true);
    try {
      const isEdit = Boolean(editingAddressId);
      const url = isEdit
        ? `${API_URL}/api/addresses/${encodeURIComponent(editingAddressId)}`
        : `${API_URL}/api/addresses`;
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          fullName: addrForm.fullName.trim(),
          phone: addrForm.phone.trim(),
          streetAddress: addrForm.streetAddress.trim(),
          apartment: addrForm.apartment.trim(),
          city: addrForm.city.trim(),
          province: addrForm.province.trim(),
          postalCode: addrForm.postalCode.trim(),
          country: 'Pakistan',
          addressType: addrForm.addressType,
          isDefault: Boolean(addrForm.isDefault),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Unable to save address.');
      setAddrModalVisible(false);
      setEditingAddressId(null);
      showBanner('success', isEdit ? 'Address updated.' : 'Address saved.');
      loadAddresses();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const confirmDeleteAddress = (addr) => {
    const addrId = addr.id || addr._id;
    Alert.alert(
      'Delete Address',
      `Remove "${addr.streetAddress}, ${addr.city}" from your saved addresses?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await fetch(`${API_URL}/api/addresses/${encodeURIComponent(addrId)}`, {
                method: 'DELETE',
                headers: authHeaders(),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.message || 'Unable to delete address.');
              showBanner('success', 'Address removed.');
              loadAddresses();
            } catch (err) {
              showBanner('error', err.message || 'Failed to remove address.');
            }
          },
        },
      ]
    );
  };

  const handleSetDefaultAddress = async (addrId) => {
    try {
      const res = await fetch(`${API_URL}/api/addresses/${encodeURIComponent(addrId)}/default`, {
        method: 'PUT',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Unable to update default address.');
      showBanner('success', 'Default address updated.');
      loadAddresses();
    } catch (err) {
      showBanner('error', err.message || 'Unable to update default address.');
    }
  };

  const handleTrackOrderLookup = async () => {
    const query = trackOrderInput.trim();
    if (!query) {
      setTrackingError('Enter your generated Order ID (e.g. PL-COD-123456).');
      setTrackedOrder(null);
      return;
    }
    setTrackingLoading(true);
    setTrackingError('');
    try {
      const res = await fetch(`${API_URL}/api/checkout/status/${encodeURIComponent(query)}`, {
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.order) {
        setTrackedOrder(null);
        setTrackingError(data.message || `No confirmed order found for "${query}".`);
      } else {
        setTrackedOrder(data.order);
        setExpandedOrderId(data.order.id || data.order._id || null);
      }
    } catch {
      setTrackedOrder(null);
      setTrackingError('Unable to track order right now. Check your connection.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleConfirmDeleteProfile = async () => {
    if (!deleteConfirmedCheck || deletingProfile) return;
    setDeletingProfile(true);
    setDeleteProfileError('');
    try {
      const res = await fetch(`${API_URL}/api/auth/delete-account`, {
        method: 'DELETE',
        headers: authHeaders(),
        body: JSON.stringify({ confirmDelete: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Unable to delete your profile right now.');
      }
      setDeleteModalVisible(false);
      if (onLogout) onLogout();
    } catch (err) {
      setDeleteProfileError(err.message || 'Failed to delete profile.');
    } finally {
      setDeletingProfile(false);
    }
  };

  const handleToggleNotifPref = async (key, nextVal) => {
    const prev = notifPrefs;
    const updated = { ...prev, [key]: nextVal };
    setNotifPrefs(updated);
    const saved = await saveNotificationPrefs(userId, updated);
    if (saved.ok) {
      showBanner('success', 'Notification preference saved.');
    } else {
      setNotifPrefs(prev);
      showBanner('error', saved.error || 'Could not persist preference.');
    }
  };

  const handleTogglePrivacyPref = async (key, nextVal) => {
    const prev = privacyPrefs;
    const updated = { ...prev, [key]: nextVal };
    setPrivacyPrefs(updated);
    const saved = await savePrivacyPrefs(userId, updated);
    if (saved.ok) {
      showBanner('success', 'Privacy preference saved.');
    } else {
      setPrivacyPrefs(prev);
      showBanner('error', saved.error || 'Could not persist privacy preference.');
    }
  };

  const handleRemoveSavedPet = async (petId) => {
    try {
      const res = await fetch(`${API_URL}/api/wishlist/remove`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ userId, petId }),
      });
      if (!res.ok) throw new Error('Could not remove pet from wishlist.');
      setSavedPets((prev) => prev.filter((p) => String(p._id || p.id) !== String(petId)));
      showBanner('success', 'Removed pet from saved wishlist.');
    } catch (err) {
      showBanner('error', err.message || 'Failed to update wishlist.');
    }
  };

  const handleRemoveSavedProduct = async (productId) => {
    const next = savedProducts.filter((p) => String(p._id || p.id) !== String(productId));
    setSavedProducts(next);
    await saveProductWishlist(
      userId,
      next.map((p) => String(p._id || p.id))
    );
    try {
      await fetch(`${API_URL}/api/wishlist/products/remove`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ userId: String(userId), productId: String(productId) }),
      });
    } catch {}
    showBanner('success', 'Removed product from wishlist.');
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showBanner('error', 'Please fill in all password fields.');
      return;
    }
    const pwdErr = validateStrongPassword(newPassword);
    if (pwdErr) {
      showBanner('error', pwdErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      showBanner('error', 'New password and confirmation do not match.');
      return;
    }

    setSavingPwd(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/change-password`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          userId,
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Unable to update password.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showBanner('success', 'Password updated securely.');
    } catch (err) {
      showBanner('error', err.message || 'Failed to update password.');
    } finally {
      setSavingPwd(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of PetLink?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: onLogout },
    ]);
  };

  const goBackMain = () => {
    setFeedback(null);
    setSubView('main');
  };

  // ================= SUBVIEW 1: MY ORDERS =================
  if (subView === 'orders') {
    return (
      <Box flex={1} bg="bg">
        <ScreenHeader
          title="My Orders"
          subtitle={`${orders.length} order${orders.length === 1 ? '' : 's'} tracked live`}
          onBack={goBackMain}
        />
        {feedback ? (
          <FeedbackBanner type={feedback.type} text={feedback.text} style={{ marginHorizontal: 16, marginTop: 12 }} />
        ) : null}
        <ScrollView
          contentContainerStyle={styles.subScroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadProfileData(true)} tintColor={tokens.primary} />
          }
        >
          {loadingStats ? (
            <VStack space="md">
              {[1, 2, 3].map((k) => (
                <Card key={k} p="lg">
                  <VStack space="sm">
                    <SkeletonBox width="45%" height={16} />
                    <SkeletonBox width="75%" height={13} />
                    <SkeletonBox width="100%" height={8} />
                  </VStack>
                </Card>
              ))}
            </VStack>
          ) : (
            <VStack space="md">
              {/* Track Order by Generated Order ID */}
              <Card p="md">
                <VStack space="sm">
                  <UIText size="xs" bold tone="secondary">
                    TRACK ORDER BY ORDER ID
                  </UIText>
                  <HStack space="sm" align="center">
                    <View style={{ flex: 1 }}>
                      <UIInput
                        icon="search"
                        value={trackOrderInput}
                        onChangeText={setTrackOrderInput}
                        placeholder="e.g. PL-COD-123456 or PL-A1B2C3D4"
                        autoCapitalize="characters"
                      />
                    </View>
                    <UIButton
                      title={trackingLoading ? '...' : 'Track'}
                      size="sm"
                      onPress={handleTrackOrderLookup}
                      disabled={trackingLoading}
                    />
                  </HStack>

                  {trackingError ? (
                    <FeedbackBanner type="error" text={trackingError} />
                  ) : null}

                  {trackedOrder ? (
                    <Box
                      p="md"
                      rounded="md"
                      style={{
                        backgroundColor: tokens.primarySoft,
                        borderWidth: 1,
                        borderColor: tokens.primaryBorder || tokens.primary,
                      }}
                    >
                      <VStack space="sm">
                        <HStack justify="space-between" align="center">
                          <UIText size="xs" bold tone="primary">
                            {trackedOrder.orderCode ||
                              `PL-${String(trackedOrder.id || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`}
                          </UIText>
                          <HStack space="xs" align="center">
                            <Badge
                              label={trackedOrder.status || 'Confirmed'}
                              action={getOrderStepIndex(trackedOrder.status) === 3 ? 'success' : 'info'}
                            />
                            <TouchableOpacity
                              onPress={() => {
                                setTrackedOrder(null);
                                setTrackOrderInput('');
                                setTrackingError('');
                              }}
                            >
                              <Feather name="x" size={14} color={tokens.textMuted} />
                            </TouchableOpacity>
                          </HStack>
                        </HStack>

                        <HStack space="xs">
                          {ORDER_STEPS.map((st, i) => (
                            <View
                              key={st}
                              style={{
                                flex: 1,
                                height: 5,
                                borderRadius: 99,
                                backgroundColor:
                                  i <= getOrderStepIndex(trackedOrder.status)
                                    ? tokens.primary
                                    : tokens.surface,
                              }}
                            />
                          ))}
                        </HStack>
                        <HStack justify="space-between">
                          {ORDER_STEPS.map((st, i) => (
                            <UIText
                              key={st}
                              size="2xs"
                              bold={i === getOrderStepIndex(trackedOrder.status)}
                              tone={i <= getOrderStepIndex(trackedOrder.status) ? 'primary' : 'muted'}
                            >
                              {st}
                            </UIText>
                          ))}
                        </HStack>
                        <UIText size="xs" tone="secondary">
                          {trackedOrder.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Card'} • PKR{' '}
                          {Number(trackedOrder.amount || 0).toLocaleString()}
                        </UIText>
                        {trackedOrder.shippingAddress?.streetAddress ? (
                          <UIText size="2xs" tone="muted">
                            Deliver To: {trackedOrder.shippingAddress.streetAddress},{' '}
                            {trackedOrder.shippingAddress.city || 'Pakistan'}
                          </UIText>
                        ) : null}
                      </VStack>
                    </Box>
                  ) : null}
                </VStack>
              </Card>

              {orders.length === 0 ? (
                <StatusStateCard
                  icon="shopping-bag"
                  tone="primary"
                  title="No Confirmed Orders Yet"
                  description="Confirmed Cash on Delivery and Paid online card orders appear here with live tracking."
                  actionLabel={onNavigateToStore ? 'Browse Pet Store' : undefined}
                  onAction={onNavigateToStore ? () => onNavigateToStore('products') : undefined}
                />
              ) : (
                orders.map((ord, idx) => {
                  const status = ord.orderStatus || ord.status || 'Confirmed';
                  const stepIdx = getOrderStepIndex(status);
                  const stepDesc = [
                    'Order received and queued.',
                    'Order confirmed and being prepared for dispatch.',
                    'Order shipped and on the way to your address.',
                    'Order delivered successfully.',
                  ][stepIdx];
                  const total = Number(ord.amount || ord.totalAmount || ord.total || 0);
                  const payMethod = String(ord.paymentMethod || 'COD').toUpperCase();
                  let itemsArr = [];
                  if (Array.isArray(ord.items)) itemsArr = ord.items;
                  else if (typeof ord.items === 'string') {
                    try {
                      itemsArr = JSON.parse(ord.items) || [];
                    } catch {
                      itemsArr = [];
                    }
                  }
                  const displayCode =
                    ord.orderCode ||
                    (String(ord.referenceId || '').startsWith('PL-')
                      ? String(ord.referenceId).toUpperCase()
                      : `PL-${String(ord.id || ord._id || idx + 1)
                          .replace(/-/g, '')
                          .slice(0, 8)
                          .toUpperCase()}`);
                  const itemNames = itemsArr.map((it) => `${it.name || 'Item'} ×${it.quantity || 1}`).join(', ');
                  const ordKey = ord.id || ord._id || idx;
                  const isExpanded = expandedOrderId === ordKey;

                  return (
                    <TouchableOpacity
                      key={ordKey}
                      activeOpacity={0.9}
                      onPress={() => setExpandedOrderId(isExpanded ? null : ordKey)}
                    >
                      <Card
                        p="lg"
                        style={isExpanded ? { borderColor: tokens.primary, borderWidth: 1.5 } : undefined}
                      >
                        <VStack space="md">
                          <HStack justify="space-between" align="center">
                            <View style={{ flex: 1, paddingRight: 8 }}>
                              <Heading size="sm" numberOfLines={1}>
                                {displayCode}
                              </Heading>
                              <UIText size="xs" tone="muted">
                                {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString() : 'Recent'} •{' '}
                                {itemsArr.length || 1} item{itemsArr.length === 1 ? '' : 's'}
                              </UIText>
                            </View>
                            <Badge
                              label={status === 'confirmed_cod' ? 'Confirmed (COD)' : status}
                              action={stepIdx === 3 ? 'success' : stepIdx >= 1 ? 'info' : 'warning'}
                            />
                          </HStack>

                          {itemNames ? (
                            <UIText size="xs" tone="secondary" numberOfLines={isExpanded ? 6 : 2}>
                              {itemNames}
                            </UIText>
                          ) : null}

                          {/* 4-Step Delivery Progress */}
                          <VStack space="xs">
                            <HStack space="xs">
                              {ORDER_STEPS.map((st, i) => (
                                <View
                                  key={st}
                                  style={{
                                    flex: 1,
                                    height: 5,
                                    borderRadius: 99,
                                    backgroundColor: i <= stepIdx ? tokens.primary : tokens.surfaceSubtle,
                                  }}
                                />
                              ))}
                            </HStack>
                            <HStack justify="space-between">
                              {ORDER_STEPS.map((st, i) => (
                                <UIText
                                  key={st}
                                  size="2xs"
                                  bold={i === stepIdx}
                                  tone={i <= stepIdx ? 'primary' : 'muted'}
                                >
                                  {st}
                                </UIText>
                              ))}
                            </HStack>
                          </VStack>

                          <HStack justify="space-between" align="center">
                            <UIText size="2xs" semibold tone="primary" style={{ flex: 1 }}>
                              {stepDesc}
                            </UIText>
                            <Feather
                              name={isExpanded ? 'chevron-up' : 'chevron-down'}
                              size={15}
                              color={tokens.textMuted}
                            />
                          </HStack>

                          {isExpanded ? (
                            <Box p="sm" rounded="md" bg="surfaceSubtle">
                              <VStack space="xs">
                                <UIText size="2xs" tone="secondary">
                                  Order ID: {displayCode}
                                </UIText>
                                <UIText size="2xs" tone="secondary">
                                  Stage: {ORDER_STEPS[stepIdx]} ({stepIdx + 1} of 4)
                                </UIText>
                                {ord.shippingAddress?.streetAddress ? (
                                  <UIText size="2xs" tone="secondary">
                                    Address: {ord.shippingAddress.fullName ? `${ord.shippingAddress.fullName}, ` : ''}
                                    {ord.shippingAddress.streetAddress}
                                    {ord.shippingAddress.city ? `, ${ord.shippingAddress.city}` : ''}
                                  </UIText>
                                ) : null}
                              </VStack>
                            </Box>
                          ) : null}

                          <Divider />

                          <HStack justify="space-between" align="center">
                            <Badge
                              label={
                                payMethod.includes('STRIPE')
                                  ? 'Online Card'
                                  : payMethod.includes('SAFE')
                                  ? 'Safepay'
                                  : 'Cash on Delivery'
                              }
                              action={payMethod === 'COD' ? 'muted' : 'success'}
                              icon="credit-card"
                            />
                            <Heading size="sm" tone="primary">
                              PKR {total.toLocaleString()}
                            </Heading>
                          </HStack>
                        </VStack>
                      </Card>
                    </TouchableOpacity>
                  );
                })
              )}
            </VStack>
          )}
        </ScrollView>
      </Box>
    );
  }

  // ================= SUBVIEW 2: SAVED ADDRESSES (FULL CRUD) =================
  if (subView === 'addresses') {
    return (
      <Box flex={1} bg="bg">
        <ScreenHeader
          title="Saved Addresses"
          subtitle="Delivery & shelter home pickup addresses"
          onBack={goBackMain}
          rightElement={<UIButton title="Add" size="sm" leftIcon="plus" onPress={openAddAddressModal} />}
        />
        {feedback ? (
          <FeedbackBanner type={feedback.type} text={feedback.text} style={{ marginHorizontal: 16, marginTop: 12 }} />
        ) : null}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          {loadingAddresses ? (
            <VStack space="md">
              <Card p="lg"><SkeletonBox height={52} /></Card>
              <Card p="lg"><SkeletonBox height={52} /></Card>
            </VStack>
          ) : addressesError ? (
            <StatusStateCard
              icon="wifi-off"
              tone="danger"
              title="Could Not Load Addresses"
              description={addressesError}
              actionLabel="Retry"
              actionIcon="refresh-cw"
              onAction={loadAddresses}
            />
          ) : addresses.length === 0 ? (
            <StatusStateCard
              icon="map-pin"
              tone="primary"
              title="No Saved Addresses"
              description="Add your home or work address for faster checkout and shelter pet pickup."
              actionLabel="Add Address"
              actionIcon="plus"
              onAction={openAddAddressModal}
            />
          ) : (
            <VStack space="md">
              {addresses.map((addr) => {
                const aid = addr.id || addr._id;
                return (
                  <Card key={aid} p="lg">
                    <VStack space="sm">
                      <HStack justify="space-between" align="center">
                        <HStack space="xs" align="center">
                          <Badge label={addr.addressType || 'Home'} action="info" icon="map-pin" />
                          {addr.isDefault ? <Badge label="Default" action="success" /> : null}
                        </HStack>
                        <HStack space="md" align="center">
                          {!addr.isDefault ? (
                            <TouchableOpacity onPress={() => handleSetDefaultAddress(aid)}>
                              <UIText size="xs" bold tone="primary">Set Default</UIText>
                            </TouchableOpacity>
                          ) : null}
                          <TouchableOpacity
                            onPress={() => openEditAddressModal(addr)}
                            accessibilityLabel="Edit address"
                          >
                            <Feather name="edit-2" size={15} color={tokens.primary} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => confirmDeleteAddress(addr)}
                            accessibilityLabel="Delete address"
                          >
                            <Feather name="trash-2" size={16} color={tokens.danger} />
                          </TouchableOpacity>
                        </HStack>
                      </HStack>
                      <Heading size="sm">{addr.fullName}</Heading>
                      <UIText size="sm" tone="secondary">
                        {addr.streetAddress}
                        {addr.apartment ? `, ${addr.apartment}` : ''}, {addr.city}
                        {addr.province ? `, ${addr.province}` : ''}
                        {addr.postalCode ? ` (${addr.postalCode})` : ''}
                      </UIText>
                      <UIText size="xs" tone="muted">{addr.phone}</UIText>
                    </VStack>
                  </Card>
                );
              })}
            </VStack>
          )}
        </ScrollView>

        {/* Add / Edit Address Modal */}
        <Modal visible={addrModalVisible} transparent animationType="slide" onRequestClose={() => setAddrModalVisible(false)}>
          <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
            <Card p="xl" style={{ width: '100%', maxWidth: 440, maxHeight: '88%' }}>
              <HStack justify="space-between" align="center" style={{ marginBottom: 12 }}>
                <Heading size="md">{editingAddressId ? 'Edit Address' : 'Add New Address'}</Heading>
                <TouchableOpacity onPress={() => setAddrModalVisible(false)}>
                  <Feather name="x" size={20} color={tokens.textMuted} />
                </TouchableOpacity>
              </HStack>

              <ScrollView showsVerticalScrollIndicator={false}>
                <VStack space="sm">
                  <UIInput
                    label="Recipient Name"
                    icon="user"
                    value={addrForm.fullName}
                    onChangeText={(v) => setAddrForm((p) => ({ ...p, fullName: v }))}
                    placeholder="Full name"
                  />
                  <UIInput
                    label="Phone Number"
                    icon="phone"
                    keyboardType="phone-pad"
                    value={addrForm.phone}
                    onChangeText={(v) => setAddrForm((p) => ({ ...p, phone: v }))}
                    placeholder="03xxxxxxxxx"
                  />
                  <UIInput
                    label="Street Address"
                    icon="map-pin"
                    value={addrForm.streetAddress}
                    onChangeText={(v) => setAddrForm((p) => ({ ...p, streetAddress: v }))}
                    placeholder="House #, Street, Sector / Block"
                  />
                  <UIInput
                    label="Apartment / Floor (Optional)"
                    value={addrForm.apartment}
                    onChangeText={(v) => setAddrForm((p) => ({ ...p, apartment: v }))}
                    placeholder="Flat, Suite, Floor"
                  />
                  <HStack space="sm">
                    <View style={{ flex: 1 }}>
                      <UIInput
                        label="City"
                        value={addrForm.city}
                        onChangeText={(v) => setAddrForm((p) => ({ ...p, city: v }))}
                        placeholder="Lahore"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <UIInput
                        label="Province"
                        value={addrForm.province}
                        onChangeText={(v) => setAddrForm((p) => ({ ...p, province: v }))}
                        placeholder="Punjab"
                      />
                    </View>
                  </HStack>

                  <UIInput
                    label="Postal Code (Optional)"
                    keyboardType="number-pad"
                    value={addrForm.postalCode}
                    onChangeText={(v) => setAddrForm((p) => ({ ...p, postalCode: v }))}
                    placeholder="e.g. 54000"
                  />

                  <VStack space="xs">
                    <UIText size="xs" bold tone="secondary">Address Label</UIText>
                    <HStack space="xs">
                      {ADDRESS_TYPES.map((type) => {
                        const active = addrForm.addressType === type;
                        return (
                          <TouchableOpacity
                            key={type}
                            style={[
                              styles.typePill,
                              {
                                backgroundColor: active ? tokens.primary : tokens.surfaceSubtle,
                                borderColor: active ? tokens.primary : tokens.border,
                              },
                            ]}
                            onPress={() => setAddrForm((p) => ({ ...p, addressType: type }))}
                          >
                            <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>{type}</UIText>
                          </TouchableOpacity>
                        );
                      })}
                    </HStack>
                  </VStack>

                  <HStack justify="space-between" align="center" style={{ paddingVertical: 6 }}>
                    <UIText size="xs" semibold tone="secondary">Set as Default Address</UIText>
                    <UISwitch
                      value={addrForm.isDefault}
                      onValueChange={(v) => setAddrForm((p) => ({ ...p, isDefault: v }))}
                    />
                  </HStack>

                  <HStack space="sm" justify="flex-end" style={{ marginTop: 6 }}>
                    <UIButton title="Cancel" action="secondary" onPress={() => setAddrModalVisible(false)} />
                    <UIButton
                      title={editingAddressId ? 'Update Address' : 'Save Address'}
                      loading={savingAddr}
                      onPress={handleSaveAddress}
                    />
                  </HStack>
                </VStack>
              </ScrollView>
            </Card>
          </View>
        </Modal>
      </Box>
    );
  }

  // ================= SUBVIEW 3: SAVED WISHLIST (PETS + PRODUCTS) =================
  if (subView === 'wishlist') {
    return (
      <Box flex={1} bg="bg">
        <ScreenHeader
          title="Saved Wishlist"
          subtitle={`${savedPets.length} pet${savedPets.length === 1 ? '' : 's'} • ${savedProducts.length} product${savedProducts.length === 1 ? '' : 's'}`}
          onBack={goBackMain}
        />
        {feedback ? (
          <FeedbackBanner type={feedback.type} text={feedback.text} style={{ marginHorizontal: 16, marginTop: 12 }} />
        ) : null}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          {loadingWishlist ? (
            <VStack space="md">
              <Card p="lg"><SkeletonBox height={54} /></Card>
              <Card p="lg"><SkeletonBox height={54} /></Card>
            </VStack>
          ) : wishlistError && savedPets.length === 0 && savedProducts.length === 0 ? (
            <StatusStateCard
              icon="wifi-off"
              tone="danger"
              title="Wishlist Unavailable"
              description={wishlistError}
              actionLabel="Retry"
              onAction={loadWishlistData}
            />
          ) : savedPets.length === 0 && savedProducts.length === 0 ? (
            <StatusStateCard
              icon="heart"
              tone="primary"
              title="No Saved Items Yet"
              description="Tap the heart icon on Marketplace companions or Pet Store products to save them here."
              actionLabel={onNavigateToStore ? 'Explore Store & Marketplace' : undefined}
              onAction={onNavigateToStore ? () => onNavigateToStore('pets') : undefined}
            />
          ) : (
            <VStack space="lg">
              {savedPets.length > 0 && (
                <VStack space="sm">
                  <Heading size="sm">Saved Marketplace Companions ({savedPets.length})</Heading>
                  {savedPets.map((pet) => {
                    const pid = pet._id || pet.id;
                    return (
                      <Card key={pid} p="md">
                        <HStack space="md" align="center" justify="space-between">
                          <View style={{ flex: 1 }}>
                            <Heading size="xs">{pet.name}</Heading>
                            <UIText size="xs" tone="muted">
                              {pet.breed || pet.species}{pet.city ? ` • ${pet.city}` : ''}
                            </UIText>
                            <Badge
                              label={pet.activeStatus === 'FOR_ADOPTION' ? 'Adoption' : 'For Sale'}
                              action={pet.activeStatus === 'FOR_ADOPTION' ? 'success' : 'info'}
                              style={{ marginTop: 4 }}
                            />
                          </View>
                          <TouchableOpacity onPress={() => handleRemoveSavedPet(pid)} style={{ padding: 6 }}>
                            <Feather name="trash-2" size={16} color={tokens.danger} />
                          </TouchableOpacity>
                        </HStack>
                      </Card>
                    );
                  })}
                </VStack>
              )}

              {savedProducts.length > 0 && (
                <VStack space="sm">
                  <Heading size="sm">Saved Store Products ({savedProducts.length})</Heading>
                  {savedProducts.map((prod) => {
                    const pid = prod._id || prod.id;
                    const price = Number(prod.salePrice || prod.regularPrice || prod.price || 0);
                    return (
                      <Card key={pid} p="md">
                        <HStack space="md" align="center" justify="space-between">
                          <View style={{ flex: 1 }}>
                            <Heading size="xs" numberOfLines={1}>{prod.name}</Heading>
                            <UIText size="xs" bold tone="primary">PKR {price.toLocaleString()}</UIText>
                          </View>
                          <TouchableOpacity onPress={() => handleRemoveSavedProduct(pid)} style={{ padding: 6 }}>
                            <Feather name="trash-2" size={16} color={tokens.danger} />
                          </TouchableOpacity>
                        </HStack>
                      </Card>
                    );
                  })}
                </VStack>
              )}
            </VStack>
          )}
        </ScrollView>
      </Box>
    );
  }

  // ================= SUBVIEW 4: NOTIFICATION PREFERENCES (PERSISTED) =================
  if (subView === 'notifications') {
    return (
      <Box flex={1} bg="bg">
        <ScreenHeader
          title="Notification Preferences"
          subtitle="Saved automatically on this device"
          onBack={goBackMain}
        />
        {feedback ? (
          <FeedbackBanner type={feedback.type} text={feedback.text} style={{ marginHorizontal: 16, marginTop: 12 }} />
        ) : null}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <Card p="lg">
            <VStack space="xs">
              <UISwitchRow
                icon="heart"
                title="Shelter Care & Meal Logs"
                description="Instant updates when your shelter logs meals, walks, or photos."
                value={notifPrefs.shelterCare}
                onValueChange={(v) => handleToggleNotifPref('shelterCare', v)}
              />
              <Divider />
              <UISwitchRow
                icon="navigation"
                iconBg={tokens.warningSoft}
                iconColor={tokens.warning}
                title="Road Pickup Checkpoints"
                description="Driver dispatch, on-the-road ETA, and arrival alerts."
                value={notifPrefs.pickupAlerts}
                onValueChange={(v) => handleToggleNotifPref('pickupAlerts', v)}
              />
              <Divider />
              <UISwitchRow
                icon="calendar"
                iconBg={tokens.successSoft}
                iconColor={tokens.success}
                title="Vaccination Reminders"
                description="Upcoming booster and wellness checkup notifications."
                value={notifPrefs.vaccineReminders}
                onValueChange={(v) => handleToggleNotifPref('vaccineReminders', v)}
              />
              <Divider />
              <UISwitchRow
                icon="package"
                iconBg={tokens.purpleSoft}
                iconColor={tokens.purple}
                title="Store Order Tracking"
                description="Order confirmation, shipping, and delivery updates."
                value={notifPrefs.orderTracking}
                onValueChange={(v) => handleToggleNotifPref('orderTracking', v)}
              />
              <Divider />
              <UISwitchRow
                icon="message-circle"
                title="Marketplace Direct Messages"
                description="Alerts when pet owners reply to your adoption or sale chats."
                value={notifPrefs.chatMessages}
                onValueChange={(v) => handleToggleNotifPref('chatMessages', v)}
              />
            </VStack>
          </Card>
        </ScrollView>
      </Box>
    );
  }

  // ================= SUBVIEW 5: PRIVACY & SECURITY (PERSISTED + DB PASSWORD) =================
  if (subView === 'security') {
    return (
      <Box flex={1} bg="bg">
        <ScreenHeader
          title="Privacy & Security"
          subtitle="Strong password management & visibility"
          onBack={goBackMain}
        />
        {feedback ? (
          <FeedbackBanner type={feedback.type} text={feedback.text} style={{ marginHorizontal: 16, marginTop: 12 }} />
        ) : null}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <VStack space="lg">
            <Card p="lg">
              <VStack space="md">
                <HStack space="sm" align="center">
                  <Box p="sm" rounded="md" bg={tokens.purpleSoft}>
                    <Feather name="lock" size={16} color={tokens.purple} />
                  </Box>
                  <View style={{ flex: 1 }}>
                    <Heading size="sm">Change Password</Heading>
                    <UIText size="xs" tone="muted">Requires 8+ chars with A-Z, a-z, 0-9 &amp; special character</UIText>
                  </View>
                </HStack>

                <UIInput
                  label="Current Password"
                  icon="key"
                  secureTextEntry={!showPwd}
                  autoCapitalize="none"
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="Enter current password"
                />

                <View>
                  <UIInput
                    label="New Strong Password"
                    icon="lock"
                    secureTextEntry={!showPwd}
                    autoCapitalize="none"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="Create a strong password"
                    rightElement={
                      <TouchableOpacity onPress={() => setShowPwd((v) => !v)} style={{ padding: 4 }}>
                        <Feather name={showPwd ? 'eye-off' : 'eye'} size={16} color={tokens.textMuted} />
                      </TouchableOpacity>
                    }
                  />
                  <PasswordStrengthMeter password={newPassword} />
                </View>

                <UIInput
                  label="Confirm New Password"
                  icon="lock"
                  secureTextEntry={!showPwd}
                  autoCapitalize="none"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter new password"
                />

                <UIButton
                  title="Update Password"
                  leftIcon="shield"
                  loading={savingPwd}
                  onPress={handleChangePassword}
                  fullWidth
                />
              </VStack>
            </Card>

            <Card p="lg">
              <VStack space="xs">
                <Heading size="sm" style={{ marginBottom: 4 }}>Visibility Controls</Heading>
                <UISwitchRow
                  icon="phone"
                  title="Show Phone on Listings"
                  description="Allow verified adopters to see your phone number."
                  value={privacyPrefs.showPhoneOnListings}
                  onValueChange={(v) => handleTogglePrivacyPref('showPhoneOnListings', v)}
                />
                <Divider />
                <UISwitchRow
                  icon="message-square"
                  title="Allow Direct Messages"
                  description="Receive pet inquiries inside PetLink Chat."
                  value={privacyPrefs.allowDirectMessages}
                  onValueChange={(v) => handleTogglePrivacyPref('allowDirectMessages', v)}
                />
                <Divider />
                <UISwitchRow
                  icon="map-pin"
                  title="Display City Publicly"
                  description="Match you with nearby clinics and shelters."
                  value={privacyPrefs.showCityPublicly}
                  onValueChange={(v) => handleTogglePrivacyPref('showCityPublicly', v)}
                />
              </VStack>
            </Card>
          </VStack>
        </ScrollView>
      </Box>
    );
  }

  // ================= SUBVIEW 6: HELP & SUPPORT =================
  if (subView === 'support') {
    const faqs = [
      {
        q: 'How do I track a Store order?',
        a: 'Open Profile → My Orders to see live status updates (Pending, Confirmed, Shipped, Delivered) for both Cash on Delivery and Safepay orders.',
      },
      {
        q: 'How does Shelter Boarding lock my pet status?',
        a: 'When you book a verified shelter, your pet is protected under In Shelter status so it cannot be double-booked. Cancelling before check-in restores Active status automatically.',
      },
      {
        q: 'Is my Safepay card payment secure?',
        a: 'Yes. Card entry and bank 3D Secure / OTP verification run directly inside Safepay Pakistan’s encrypted checkout and are verified server-side before confirming your order.',
      },
    ];
    return (
      <Box flex={1} bg="bg">
        <ScreenHeader
          title="Help & Support"
          subtitle="FAQs & direct PetLink support"
          onBack={goBackMain}
        />
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <VStack space="md">
            <Card p="lg">
              <VStack space="sm">
                <Heading size="md">Need Assistance?</Heading>
                <UIText size="sm" tone="secondary">
                  Reach our team for order tracking, shelter stay issues, or account recovery help.
                </UIText>
                <UIButton
                  title="Email PetLink Support"
                  leftIcon="mail"
                  onPress={() =>
                    Linking.openURL('mailto:support@petlink.pk?subject=PetLink%20Mobile%20Support').catch(() =>
                      Alert.alert('Support Email', 'Please write to support@petlink.pk from your email app.')
                    )
                  }
                  fullWidth
                />
                <UIButton
                  title="Open PetLink Web Portal"
                  action="outline"
                  leftIcon="globe"
                  onPress={() => Linking.openURL('https://pet-link-ashen.vercel.app').catch(() => {})}
                  fullWidth
                />
              </VStack>
            </Card>

            <VStack space="sm">
              <Heading size="sm">Frequently Asked Questions</Heading>
              {faqs.map((item) => (
                <Card key={item.q} p="md">
                  <VStack space="xs">
                    <Heading size="xs">{item.q}</Heading>
                    <UIText size="xs" tone="secondary" style={{ lineHeight: 18 }}>
                      {item.a}
                    </UIText>
                  </VStack>
                </Card>
              ))}
            </VStack>
          </VStack>
        </ScrollView>
      </Box>
    );
  }

  // ================= SUBVIEW 7: ABOUT PETLINK =================
  if (subView === 'about') {
    return (
      <Box flex={1} bg="bg">
        <ScreenHeader
          title="About PetLink"
          subtitle="Version & platform information"
          onBack={goBackMain}
        />
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <VStack space="md">
            <Card p="xl">
              <VStack space="sm" align="center">
                <Image source={require('../../assets/logo/logo.jpeg')} style={styles.aboutLogo} />
                <Heading size="xl">PetLink</Heading>
                <Badge label="Version 1.0.0" action="info" />
                <UIText size="sm" tone="secondary" center style={{ lineHeight: 20, marginTop: 4 }}>
                  PetLink connects pet parents across Pakistan with verified boarding shelters, nearby veterinary clinics, pet care essentials, health vault records, and responsible adoption.
                </UIText>
              </VStack>
            </Card>

            <Card p="lg">
              <VStack space="sm">
                <HStack justify="space-between">
                  <UIText size="xs" tone="muted">Platform Edition</UIText>
                  <UIText size="xs" bold>Pet Parent Mobile App</UIText>
                </HStack>
                <Divider />
                <HStack justify="space-between">
                  <UIText size="xs" tone="muted">Payments</UIText>
                  <UIText size="xs" bold>Safepay Pakistan &amp; COD</UIText>
                </HStack>
                <Divider />
                <HStack justify="space-between">
                  <UIText size="xs" tone="muted">Web Companion</UIText>
                  <UIText size="xs" bold tone="primary">pet-link-ashen.vercel.app</UIText>
                </HStack>
              </VStack>
            </Card>
          </VStack>
        </ScrollView>
      </Box>
    );
  }

  // ================= MAIN PROFILE VIEW =================
  const locationLabel = [user.city, user.country].filter(Boolean).join(', ') || user.address || 'Pakistan';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.mainScroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => loadProfileData(true)} tintColor={tokens.primary} />
      }
    >
      {/* Static PetLink Brand Name Card + Identity Section */}
      <Box bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border, paddingBottom: 20 }}>
        <View style={[styles.petlinkBrandCard, { backgroundColor: tokens.heroBg }]}>
          <View style={styles.brandDecorOrbLarge} />
          <View style={styles.brandDecorOrbSmall} />
          <HStack space="md" align="center" justify="space-between" style={{ zIndex: 2 }}>
            <HStack space="sm" align="center">
              <Image
                source={require('../../assets/logo/logo.jpeg')}
                style={styles.brandCardLogo}
              />
              <View>
                <Heading size="xl" tone="inverse" style={{ letterSpacing: -0.5 }}>
                  PetLink
                </Heading>
                <UIText size="xs" style={{ color: 'rgba(219, 234, 254, 0.92)' }}>
                  Bringing paws &amp; people together
                </UIText>
              </View>
            </HStack>
            <View style={styles.memberCardPill}>
              <Feather name="shield" size={11} color="#FFFFFF" />
              <UIText size="2xs" bold tone="inverse">MEMBER CARD</UIText>
            </View>
          </HStack>
        </View>

        {/* Overlapping Avatar + Identity */}
        <VStack space="xs" align="center" style={{ paddingHorizontal: 20, marginTop: -46 }}>
          <View style={styles.avatarRingWrap}>
            <UserAvatar
              src={user.profilePic}
              name={user.name}
              email={user.email}
              size={94}
              style={{ borderWidth: 4, borderColor: tokens.surface }}
            />
            <TouchableOpacity
              style={[styles.avatarCameraBtn, { backgroundColor: tokens.primary, borderColor: tokens.surface }]}
              onPress={handleEditPic}
              disabled={uploadingPic}
            >
              {uploadingPic ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Feather name="camera" size={14} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>

          <HStack space="xs" align="center" style={{ marginTop: 4 }}>
            <Heading size="xl">{user.name}</Heading>
          </HStack>

          <HStack space="sm" align="center" wrap justify="center">
            <UIText size="sm" tone="muted">@{user.username || user.email?.split('@')[0]}</UIText>
            <Badge label="Pet Parent" action="info" icon="shield" />
          </HStack>

          <HStack space="xs" align="center" style={{ marginTop: 2 }}>
            <Feather name="map-pin" size={12} color={tokens.textMuted} />
            <UIText size="xs" tone="muted">{locationLabel}</UIText>
          </HStack>

          {user.bio ? (
            <UIText size="sm" tone="secondary" center style={{ maxWidth: 320, marginTop: 4 }}>
              {user.bio}
            </UIText>
          ) : null}
        </VStack>
      </Box>

      {feedback ? (
        <FeedbackBanner type={feedback.type} text={feedback.text} style={{ marginHorizontal: 16, marginTop: 12 }} />
      ) : null}

      {statsError ? (
        <FeedbackBanner type="warning" text={statsError} style={{ marginHorizontal: 16, marginTop: 12 }} />
      ) : null}

      <VStack space="lg" style={{ padding: 16 }}>
        {/* Live 3-Column Metrics Ribbon (All 3 Navigable) */}
        <Card p="md">
          <HStack justify="space-between" align="center">
            {[
              {
                label: 'My Pets',
                val: petsCount,
                icon: 'heart',
                color: tokens.primary,
                bg: tokens.primarySoft,
                onPress: onNavigateToMyPets,
              },
              {
                label: 'Orders',
                val: orders.length,
                icon: 'shopping-bag',
                color: tokens.success,
                bg: tokens.successSoft,
                onPress: () => setSubView('orders'),
              },
              {
                label: 'Shelter Stays',
                val: staysCount,
                icon: 'home',
                color: tokens.warning,
                bg: tokens.warningSoft,
                onPress: onNavigateToShelteredPets,
              },
            ].map((stat, idx) => (
              <TouchableOpacity
                key={stat.label}
                activeOpacity={stat.onPress ? 0.72 : 1}
                onPress={stat.onPress}
                style={[
                  styles.statCell,
                  idx > 0 && { borderLeftWidth: 1, borderLeftColor: tokens.border },
                ]}
              >
                <Box p="sm" rounded="md" bg={stat.bg} style={{ marginBottom: 6 }}>
                  <Feather name={stat.icon} size={15} color={stat.color} />
                </Box>
                {loadingStats ? (
                  <SkeletonBox width={30} height={20} style={{ marginBottom: 4 }} />
                ) : (
                  <Heading size="lg">{stat.val}</Heading>
                )}
                <UIText size="xs" tone="muted">{stat.label}</UIText>
              </TouchableOpacity>
            ))}
          </HStack>
        </Card>

        {/* Contact Summary Card */}
        <Card p="md" variant="outline">
          <VStack space="sm">
            <HStack space="md" align="center">
              <Feather name="mail" size={15} color={tokens.primary} />
              <UIText size="sm" semibold style={{ flex: 1 }} numberOfLines={1}>{user.email}</UIText>
            </HStack>
            <Divider />
            <HStack space="md" align="center">
              <Feather name="phone" size={15} color={tokens.success} />
              <UIText size="sm" semibold>{user.phone || 'Add phone in Account Settings'}</UIText>
            </HStack>
          </VStack>
        </Card>

        {/* Appearance Card (Light / Dark Mode Toggle) */}
        <Card p="md">
          <UISwitchRow
            icon={isDark ? 'moon' : 'sun'}
            iconBg={isDark ? tokens.purpleSoft : tokens.warningSoft}
            iconColor={isDark ? tokens.purple : tokens.warning}
            title="Dark Mode"
            description={isDark ? 'Dark surfaces active across app' : 'Switch to comfortable dark theme'}
            value={isDark}
            onValueChange={toggleColorMode}
          />
        </Card>

        {/* Account & Preferences Menu */}
        <VStack space="xs">
          <UIText size="xs" bold tone="muted" style={{ paddingLeft: 4, letterSpacing: 0.7 }}>
            ACCOUNT &amp; PREFERENCES
          </UIText>
          <Card p="none">
            <MenuListItem
              icon="settings"
              iconBg={tokens.primarySoft}
              iconColor={tokens.primary}
              title="Account Settings"
              subtitle="Edit name, bio, city, and personal details"
              onPress={onNavigateToSettings}
            />
            <MenuListItem
              icon="shopping-bag"
              iconBg={tokens.successSoft}
              iconColor={tokens.success}
              title="My Orders"
              subtitle="Track store deliveries and payment status"
              badgeText={orders.length > 0 ? String(orders.length) : undefined}
              onPress={() => setSubView('orders')}
            />
            <MenuListItem
              icon="heart"
              iconBg={tokens.dangerSoft}
              iconColor={tokens.danger}
              title="Saved Wishlist"
              subtitle="View saved marketplace pets & store items"
              onPress={() => setSubView('wishlist')}
            />
            <MenuListItem
              icon="map-pin"
              iconBg={tokens.warningSoft}
              iconColor={tokens.warning}
              title="Saved Addresses"
              subtitle="Manage home delivery & pet pickup addresses"
              onPress={() => setSubView('addresses')}
            />
            <MenuListItem
              icon="bell"
              iconBg={tokens.primarySoft}
              iconColor={tokens.primary}
              title="Notification Preferences"
              subtitle="Control shelter care, pickup & vaccine alerts"
              onPress={() => setSubView('notifications')}
            />
            <MenuListItem
              icon="shield"
              iconBg={tokens.purpleSoft}
              iconColor={tokens.purple}
              title="Privacy & Security"
              subtitle="Update strong password & profile visibility"
              onPress={() => setSubView('security')}
              isLast
            />
          </Card>
        </VStack>

        {/* Support & Info */}
        <VStack space="xs">
          <UIText size="xs" bold tone="muted" style={{ paddingLeft: 4, letterSpacing: 0.7 }}>
            SUPPORT &amp; APP INFO
          </UIText>
          <Card p="none">
            <MenuListItem
              icon="help-circle"
              iconBg={tokens.primarySoft}
              iconColor={tokens.primary}
              title="Help & Support"
              subtitle="FAQs, order help & direct support email"
              onPress={() => setSubView('support')}
            />
            <MenuListItem
              icon="info"
              iconBg={tokens.surfaceSubtle}
              iconColor={tokens.textSecondary}
              title="About PetLink"
              subtitle="Version 1.0.0 • Pet Parent Mobile App"
              onPress={() => setSubView('about')}
              isLast
            />
          </Card>
        </VStack>

        {/* Session & Danger Zone Card */}
        <Card p="none">
          <MenuListItem
            icon="trash-2"
            title="Delete Profile"
            subtitle="Permanently delete your PetLink account and data"
            destructive
            onPress={() => {
              setDeleteConfirmedCheck(false);
              setDeleteProfileError('');
              setDeleteModalVisible(true);
            }}
          />
          <MenuListItem
            icon="log-out"
            title="Sign Out"
            subtitle="End your PetLink mobile session safely"
            destructive
            onPress={confirmLogout}
            isLast
          />
        </Card>
      </VStack>

      {/* Delete Profile Confirmation Modal with Mandatory Checkbox */}
      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !deletingProfile && setDeleteModalVisible(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: tokens.overlay,
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <Card p="xl">
            <VStack space="md">
              <HStack justify="space-between" align="center">
                <HStack space="sm" align="center">
                  <Box
                    rounded="md"
                    style={{
                      width: 38,
                      height: 38,
                      backgroundColor: tokens.dangerSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Feather name="alert-triangle" size={18} color={tokens.danger} />
                  </Box>
                  <View>
                    <Heading size="md">Delete Your Profile?</Heading>
                    <UIText size="2xs" tone="muted">This action cannot be undone</UIText>
                  </View>
                </HStack>
                <TouchableOpacity
                  onPress={() => !deletingProfile && setDeleteModalVisible(false)}
                  disabled={deletingProfile}
                >
                  <Feather name="x" size={18} color={tokens.textMuted} />
                </TouchableOpacity>
              </HStack>

              <UIText size="xs" tone="secondary" style={{ lineHeight: 18 }}>
                Deleting your PetLink account permanently removes your profile, registered pets, saved addresses, messages, and notifications.
              </UIText>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setDeleteConfirmedCheck((prev) => !prev)}
                disabled={deletingProfile}
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: tokens.dangerSoft,
                  borderWidth: 1,
                  borderColor: tokens.dangerBorder || tokens.danger,
                }}
              >
                <View
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 5,
                    borderWidth: 1.5,
                    borderColor: tokens.danger,
                    backgroundColor: deleteConfirmedCheck ? tokens.danger : tokens.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 1,
                  }}
                >
                  {deleteConfirmedCheck && <Feather name="check" size={12} color="#FFFFFF" />}
                </View>
                <UIText size="xs" bold tone="danger" style={{ flex: 1, lineHeight: 17 }}>
                  I understand that deleting my PetLink profile is permanent and cannot be undone.
                </UIText>
              </TouchableOpacity>

              {deleteProfileError ? (
                <FeedbackBanner type="error" text={deleteProfileError} />
              ) : null}

              <HStack space="sm" justify="flex-end">
                <UIButton
                  title="Cancel"
                  size="sm"
                  action="outline"
                  onPress={() => setDeleteModalVisible(false)}
                  disabled={deletingProfile}
                />
                <UIButton
                  title={deletingProfile ? 'Deleting...' : 'Delete Profile'}
                  size="sm"
                  action="danger"
                  onPress={handleConfirmDeleteProfile}
                  disabled={!deleteConfirmedCheck || deletingProfile}
                />
              </HStack>
            </VStack>
          </Card>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  mainScroll: {
    paddingBottom: 28,
  },
  subScroll: {
    padding: 16,
    paddingBottom: 32,
  },
  petlinkBrandCard: {
    width: '100%',
    height: 136,
    paddingHorizontal: 18,
    paddingTop: 18,
    position: 'relative',
    overflow: 'hidden',
  },
  brandDecorOrbLarge: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    right: -55,
    top: -75,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  brandDecorOrbSmall: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    left: -35,
    bottom: -55,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
  },
  brandCardLogo: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  aboutLogo: {
    width: 72,
    height: 72,
    borderRadius: 20,
  },
  memberCardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  avatarRingWrap: {
    position: 'relative',
  },
  avatarCameraBtn: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  typePill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
});
