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
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { uploadUriToCloudinary } from '../utils/uploadMedia';
import { validateStrongPassword } from '../utils/passwordPolicy';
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
  UISwitchRow,
  MenuListItem,
  SkeletonBox,
  useUITheme,
} from '../components/ui';

const ORDER_STEPS = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];

const getOrderStepIndex = (status = '') => {
  const s = String(status).toLowerCase();
  if (s.includes('deliver') || s.includes('complet')) return 3;
  if (s.includes('ship') || s.includes('transit') || s.includes('dispatch')) return 2;
  if (s.includes('confirm') || s.includes('process') || s.includes('paid')) return 1;
  return 0;
};

export default function Profile({ user, onNavigateToSettings, onLogout, onUpdateUser }) {
  const { tokens, isDark, toggleColorMode } = useUITheme();

  // Active subview: 'main' | 'orders' | 'addresses' | 'notifications' | 'security'
  const [subView, setSubView] = useState('main');
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingPic, setUploadingPic] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  // Live dynamic stats & records
  const [loadingStats, setLoadingStats] = useState(true);
  const [petsCount, setPetsCount] = useState(0);
  const [orders, setOrders] = useState([]);
  const [staysCount, setStaysCount] = useState(0);

  // Saved Addresses state
  const [addresses, setAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [addAddrVisible, setAddAddrVisible] = useState(false);
  const [savingAddr, setSavingAddr] = useState(false);
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    phone: '',
    streetAddress: '',
    city: 'Lahore',
    province: 'Punjab',
    addressType: 'Home',
  });

  // Notification & Privacy toggles
  const [notifPrefs, setNotifPrefs] = useState({
    shelterCare: true,
    pickupAlerts: true,
    vaccineReminders: true,
    orderTracking: true,
    chatMessages: true,
  });

  const [privacyPrefs, setPrivacyPrefs] = useState({
    showPhoneOnListings: true,
    allowDirectMessages: true,
    showCityPublicly: true,
  });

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
    if (userId) headers['x-requester-id'] = userId;
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;
    return headers;
  }, [userId, user?.token]);

  const showBanner = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  const loadProfileData = useCallback(async (isRefresh = false) => {
    if (!userId) return;
    if (isRefresh) setRefreshing(true);
    else setLoadingStats(true);

    try {
      const headers = authHeaders();
      const [petsRes, ordersRes, staysRes] = await Promise.all([
        fetch(`${API_URL}/api/pets/owner/${userId}`, { headers }).catch(() => null),
        fetch(
          `${API_URL}/api/checkout/orders/user${user?.email ? `?email=${encodeURIComponent(user.email)}` : ''}`,
          { headers }
        ).catch(() => null),
        fetch(`${API_URL}/api/shelter/bookings/user/${userId}`, { headers }).catch(() => null),
      ]);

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
        const list = Array.isArray(staysData) ? staysData : (staysData?.bookings || []);
        setStaysCount(list.length);
      }
    } catch (err) {
      console.log('Mobile profile stats error:', err);
    } finally {
      setLoadingStats(false);
      setRefreshing(false);
    }
  }, [userId, user?.email, authHeaders]);

  const loadAddresses = useCallback(async () => {
    if (!userId) return;
    setLoadingAddresses(true);
    try {
      const res = await fetch(`${API_URL}/api/addresses`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setAddresses(Array.isArray(data) ? data : (data?.addresses || []));
      }
    } catch (err) {
      console.log('Mobile addresses load error:', err);
    } finally {
      setLoadingAddresses(false);
    }
  }, [userId, authHeaders]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  useEffect(() => {
    if (subView === 'addresses') {
      loadAddresses();
    }
  }, [subView, loadAddresses]);

  if (!user) return null;

  const handleEditPic = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Camera roll permission is needed to update your profile photo.');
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
        await onUpdateUser({ ...user, profilePic: uploadedUrl });
        showBanner('success', 'Profile photo updated.');
      } catch (err) {
        showBanner('error', 'Failed to upload profile photo.');
      } finally {
        setUploadingPic(false);
      }
    }
  };

  const handleEditCover = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Camera roll permission is needed to update your cover photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });

    if (!result.canceled && onUpdateUser) {
      try {
        setUploadingCover(true);
        const uploadedUrl = await uploadUriToCloudinary(result.assets[0].uri, 'petlink/covers');
        await onUpdateUser({ ...user, coverPhoto: uploadedUrl });
        showBanner('success', 'Cover photo updated.');
      } catch (err) {
        showBanner('error', 'Failed to upload cover photo.');
      } finally {
        setUploadingCover(false);
      }
    }
  };

  const handleSaveAddress = async () => {
    if (!addrForm.fullName.trim() || !addrForm.phone.trim() || !addrForm.streetAddress.trim() || !addrForm.city.trim()) {
      showBanner('error', 'Please complete Name, Phone, Street Address, and City.');
      return;
    }

    setSavingAddr(true);
    try {
      const res = await fetch(`${API_URL}/api/addresses`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          ...addrForm,
          country: 'Pakistan',
          isDefault: addresses.length === 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Unable to save address.');
      setAddAddrVisible(false);
      setAddrForm({
        fullName: user.name || '',
        phone: user.phone || '',
        streetAddress: '',
        city: user.city || 'Lahore',
        province: user.province || 'Punjab',
        addressType: 'Home',
      });
      showBanner('success', 'Address saved.');
      loadAddresses();
    } catch (err) {
      showBanner('error', err.message || 'Failed to save address.');
    } finally {
      setSavingAddr(false);
    }
  };

  const handleDeleteAddress = async (addrId) => {
    try {
      const res = await fetch(`${API_URL}/api/addresses/${addrId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok) {
        setAddresses((prev) => prev.filter((a) => (a.id || a._id) !== addrId));
        showBanner('success', 'Address removed.');
      }
    } catch (err) {
      showBanner('error', 'Failed to remove address.');
    }
  };

  const handleSetDefaultAddress = async (addrId) => {
    try {
      const res = await fetch(`${API_URL}/api/addresses/${addrId}/default`, {
        method: 'PUT',
        headers: authHeaders(),
      });
      if (res.ok) {
        showBanner('success', 'Default address updated.');
        loadAddresses();
      }
    } catch (err) {
      showBanner('error', 'Unable to update default address.');
    }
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

  const renderFeedbackBanner = () => {
    if (!feedback) return null;
    const isErr = feedback.type === 'error';
    return (
      <Box
        px="md"
        py="sm"
        rounded="md"
        style={{
          marginHorizontal: 16,
          marginTop: 12,
          backgroundColor: isErr ? tokens.dangerSoft : tokens.successSoft,
          borderWidth: 1,
          borderColor: isErr ? tokens.dangerBorder : tokens.successBorder,
        }}
      >
        <HStack space="sm" align="center">
          <Feather name={isErr ? 'alert-circle' : 'check-circle'} size={15} color={isErr ? tokens.danger : tokens.success} />
          <UIText size="sm" semibold tone={isErr ? 'danger' : 'success'} style={{ flex: 1 }}>
            {feedback.text}
          </UIText>
        </HStack>
      </Box>
    );
  };

  const renderSubHeader = (title, subtitle, rightAction = null) => (
    <Box
      px="lg"
      py="md"
      bg="surface"
      style={{
        borderBottomWidth: 1,
        borderBottomColor: tokens.border,
      }}
    >
      <HStack space="md" align="center" justify="space-between">
        <HStack space="md" align="center" style={{ flex: 1 }}>
          <TouchableOpacity
            onPress={() => {
              setFeedback(null);
              setSubView('main');
            }}
            style={[styles.backBtn, { backgroundColor: tokens.surfaceSubtle }]}
          >
            <Feather name="arrow-left" size={18} color={tokens.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Heading size="md">{title}</Heading>
            <UIText size="xs" tone="muted">{subtitle}</UIText>
          </View>
        </HStack>
        {rightAction}
      </HStack>
    </Box>
  );

  // ================= SUBVIEW 1: MY ORDERS (LIVE TRACKING) =================
  if (subView === 'orders') {
    return (
      <Box flex={1} bg="bg">
        {renderSubHeader('My Orders', `${orders.length} order${orders.length === 1 ? '' : 's'} tracked live`)}
        {renderFeedbackBanner()}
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
          ) : orders.length === 0 ? (
            <Card p="2xl" variant="outline">
              <VStack space="sm" align="center">
                <Box p="md" rounded="full" bg={tokens.primarySoft}>
                  <Feather name="shopping-bag" size={26} color={tokens.primary} />
                </Box>
                <Heading size="md" center>No Orders Yet</Heading>
                <UIText size="sm" tone="muted" center>
                  Store orders placed with Safepay Pakistan or Cash on Delivery will appear here with live tracking.
                </UIText>
              </VStack>
            </Card>
          ) : (
            <VStack space="md">
              {orders.map((ord, idx) => {
                const status = ord.orderStatus || ord.status || 'Pending';
                const stepIdx = getOrderStepIndex(status);
                const total = Number(ord.totalAmount || ord.total || 0);
                const payMethod = String(ord.paymentMethod || 'COD').toUpperCase();
                const itemsArr = Array.isArray(ord.items) ? ord.items : [];
                return (
                  <Card key={ord.id || ord._id || idx} p="lg">
                    <VStack space="md">
                      <HStack justify="space-between" align="center">
                        <View>
                          <Heading size="sm">Order #{String(ord.id || ord._id || idx).slice(-6).toUpperCase()}</Heading>
                          <UIText size="xs" tone="muted">
                            {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString() : 'Recent'} • {itemsArr.length || 1} item{itemsArr.length === 1 ? '' : 's'}
                          </UIText>
                        </View>
                        <Badge
                          label={status}
                          action={stepIdx === 3 ? 'success' : stepIdx >= 1 ? 'info' : 'warning'}
                        />
                      </HStack>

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

                      <Divider />

                      <HStack justify="space-between" align="center">
                        <Badge
                          label={payMethod.includes('SAFE') ? 'Safepay' : payMethod}
                          action={payMethod.includes('SAFE') ? 'success' : 'muted'}
                          icon="credit-card"
                        />
                        <Heading size="sm" tone="primary">
                          PKR {total.toLocaleString()}
                        </Heading>
                      </HStack>
                    </VStack>
                  </Card>
                );
              })}
            </VStack>
          )}
        </ScrollView>
      </Box>
    );
  }

  // ================= SUBVIEW 2: SAVED ADDRESSES =================
  if (subView === 'addresses') {
    return (
      <Box flex={1} bg="bg">
        {renderSubHeader(
          'Saved Addresses',
          'Delivery & shelter home pickup addresses',
          <UIButton
            title="Add"
            size="sm"
            leftIcon="plus"
            onPress={() => {
              setAddrForm({
                fullName: user.name || '',
                phone: user.phone || '',
                streetAddress: '',
                city: user.city || 'Lahore',
                province: user.province || 'Punjab',
                addressType: 'Home',
              });
              setAddAddrVisible(true);
            }}
          />
        )}
        {renderFeedbackBanner()}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          {loadingAddresses ? (
            <VStack space="md">
              <Card p="lg"><SkeletonBox height={52} /></Card>
              <Card p="lg"><SkeletonBox height={52} /></Card>
            </VStack>
          ) : addresses.length === 0 ? (
            <Card p="2xl" variant="outline">
              <VStack space="sm" align="center">
                <Box p="md" rounded="full" bg={tokens.primarySoft}>
                  <Feather name="map-pin" size={24} color={tokens.primary} />
                </Box>
                <Heading size="md" center>No Saved Addresses</Heading>
                <UIText size="sm" tone="muted" center>
                  Add your home or work address for faster checkout and shelter pet pickup.
                </UIText>
              </VStack>
            </Card>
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
                          {addr.isDefault && <Badge label="Default" action="success" />}
                        </HStack>
                        <HStack space="sm">
                          {!addr.isDefault && (
                            <TouchableOpacity onPress={() => handleSetDefaultAddress(aid)}>
                              <UIText size="xs" bold tone="primary">Set Default</UIText>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity onPress={() => handleDeleteAddress(aid)}>
                            <Feather name="trash-2" size={16} color={tokens.danger} />
                          </TouchableOpacity>
                        </HStack>
                      </HStack>
                      <Heading size="sm">{addr.fullName}</Heading>
                      <UIText size="sm" tone="secondary">
                        {addr.streetAddress}{addr.apartment ? `, ${addr.apartment}` : ''}, {addr.city}
                        {addr.province ? `, ${addr.province}` : ''}
                      </UIText>
                      <UIText size="xs" tone="muted">{addr.phone}</UIText>
                    </VStack>
                  </Card>
                );
              })}
            </VStack>
          )}
        </ScrollView>

        {/* Add Address Modal */}
        <Modal visible={addAddrVisible} transparent animationType="slide" onRequestClose={() => setAddAddrVisible(false)}>
          <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
            <Card p="xl" style={{ width: '100%', maxWidth: 440 }}>
              <VStack space="md">
                <HStack justify="space-between" align="center">
                  <Heading size="md">Add New Address</Heading>
                  <TouchableOpacity onPress={() => setAddAddrVisible(false)}>
                    <Feather name="x" size={20} color={tokens.textMuted} />
                  </TouchableOpacity>
                </HStack>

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
                <HStack space="sm">
                  <UIInput
                    label="City"
                    value={addrForm.city}
                    onChangeText={(v) => setAddrForm((p) => ({ ...p, city: v }))}
                    placeholder="Lahore"
                    style={{ flex: 1 }}
                  />
                  <UIInput
                    label="Province"
                    value={addrForm.province}
                    onChangeText={(v) => setAddrForm((p) => ({ ...p, province: v }))}
                    placeholder="Punjab"
                    style={{ flex: 1 }}
                  />
                </HStack>

                <HStack space="sm" justify="flex-end" style={{ marginTop: 4 }}>
                  <UIButton title="Cancel" action="secondary" onPress={() => setAddAddrVisible(false)} />
                  <UIButton title="Save Address" loading={savingAddr} onPress={handleSaveAddress} />
                </HStack>
              </VStack>
            </Card>
          </View>
        </Modal>
      </Box>
    );
  }

  // ================= SUBVIEW 3: NOTIFICATION PREFERENCES =================
  if (subView === 'notifications') {
    return (
      <Box flex={1} bg="bg">
        {renderSubHeader('Notification Preferences', 'Choose which alerts PetLink sends you')}
        {renderFeedbackBanner()}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <Card p="lg">
            <VStack space="xs">
              <UISwitchRow
                icon="heart"
                title="Shelter Care & Meal Logs"
                description="Instant updates when your shelter logs meals, walks, or photos."
                value={notifPrefs.shelterCare}
                onValueChange={(v) => {
                  setNotifPrefs((p) => ({ ...p, shelterCare: v }));
                  showBanner('success', 'Notification preference saved.');
                }}
              />
              <Divider />
              <UISwitchRow
                icon="navigation"
                iconBg={tokens.warningSoft}
                iconColor={tokens.warning}
                title="Road Pickup Checkpoints"
                description="Driver dispatch, on-the-road ETA, and arrival alerts."
                value={notifPrefs.pickupAlerts}
                onValueChange={(v) => {
                  setNotifPrefs((p) => ({ ...p, pickupAlerts: v }));
                  showBanner('success', 'Notification preference saved.');
                }}
              />
              <Divider />
              <UISwitchRow
                icon="calendar"
                iconBg={tokens.successSoft}
                iconColor={tokens.success}
                title="Vaccination Reminders"
                description="Upcoming booster and wellness checkup notifications."
                value={notifPrefs.vaccineReminders}
                onValueChange={(v) => {
                  setNotifPrefs((p) => ({ ...p, vaccineReminders: v }));
                  showBanner('success', 'Notification preference saved.');
                }}
              />
              <Divider />
              <UISwitchRow
                icon="package"
                iconBg={tokens.purpleSoft}
                iconColor={tokens.purple}
                title="Store Order Tracking"
                description="Order confirmation, shipping, and delivery updates."
                value={notifPrefs.orderTracking}
                onValueChange={(v) => {
                  setNotifPrefs((p) => ({ ...p, orderTracking: v }));
                  showBanner('success', 'Notification preference saved.');
                }}
              />
              <Divider />
              <UISwitchRow
                icon="message-circle"
                title="Marketplace Direct Messages"
                description="Alerts when pet owners reply to your adoption or sale chats."
                value={notifPrefs.chatMessages}
                onValueChange={(v) => {
                  setNotifPrefs((p) => ({ ...p, chatMessages: v }));
                  showBanner('success', 'Notification preference saved.');
                }}
              />
            </VStack>
          </Card>
        </ScrollView>
      </Box>
    );
  }

  // ================= SUBVIEW 4: PRIVACY & SECURITY =================
  if (subView === 'security') {
    return (
      <Box flex={1} bg="bg">
        {renderSubHeader('Privacy & Security', 'Strong password management & visibility')}
        {renderFeedbackBanner()}
        <ScrollView contentContainerStyle={styles.subScroll} showsVerticalScrollIndicator={false}>
          <VStack space="lg">
            <Card p="lg">
              <VStack space="md">
                <HStack space="sm" align="center">
                  <Box p="sm" rounded="md" bg={tokens.purpleSoft}>
                    <Feather name="lock" size={16} color={tokens.purple} />
                  </Box>
                  <View>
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
                  onValueChange={(v) => setPrivacyPrefs((p) => ({ ...p, showPhoneOnListings: v }))}
                />
                <Divider />
                <UISwitchRow
                  icon="message-square"
                  title="Allow Direct Messages"
                  description="Receive pet inquiries inside PetLink Chat."
                  value={privacyPrefs.allowDirectMessages}
                  onValueChange={(v) => setPrivacyPrefs((p) => ({ ...p, allowDirectMessages: v }))}
                />
                <Divider />
                <UISwitchRow
                  icon="map-pin"
                  title="Display City Publicly"
                  description="Match you with nearby clinics and shelters."
                  value={privacyPrefs.showCityPublicly}
                  onValueChange={(v) => setPrivacyPrefs((p) => ({ ...p, showCityPublicly: v }))}
                />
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
      {/* Hero Cover + Identity Section */}
      <Box bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border, paddingBottom: 20 }}>
        <TouchableOpacity
          activeOpacity={0.9}
          style={[styles.coverContainer, { backgroundColor: tokens.heroBg }]}
          onPress={handleEditCover}
          disabled={uploadingCover}
        >
          {user.coverPhoto ? (
            <Image source={{ uri: user.coverPhoto }} style={styles.coverPhoto} />
          ) : (
            <View style={[styles.coverDecorCircle, { backgroundColor: 'rgba(255,255,255,0.09)' }]} />
          )}

          <View style={styles.coverOverlayBtn}>
            {uploadingCover ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Feather name="camera" size={12} color="#FFFFFF" />
                <UIText size="xs" semibold tone="inverse">Edit Cover</UIText>
              </>
            )}
          </View>
        </TouchableOpacity>

        {/* Overlapping Avatar + Identity */}
        <VStack space="xs" align="center" style={{ paddingHorizontal: 20, marginTop: -48 }}>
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

      {renderFeedbackBanner()}

      <VStack space="lg" style={{ padding: 16 }}>
        {/* Live 3-Column Metrics Ribbon */}
        <Card p="md">
          <HStack justify="space-between" align="center">
            {[
              { label: 'My Pets', val: petsCount, icon: 'heart', color: tokens.primary, bg: tokens.primarySoft },
              { label: 'Orders', val: orders.length, icon: 'shopping-bag', color: tokens.success, bg: tokens.successSoft, onPress: () => setSubView('orders') },
              { label: 'Shelter Stays', val: staysCount, icon: 'home', color: tokens.warning, bg: tokens.warningSoft },
            ].map((stat, idx) => (
              <TouchableOpacity
                key={stat.label}
                activeOpacity={stat.onPress ? 0.75 : 1}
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

        {/* Session Card */}
        <Card p="none">
          <MenuListItem
            icon="log-out"
            title="Sign Out"
            subtitle="End your PetLink mobile session safely"
            destructive
            onPress={onLogout}
            isLast
          />
        </Card>
      </VStack>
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
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverContainer: {
    width: '100%',
    height: 128,
    position: 'relative',
    overflow: 'hidden',
  },
  coverPhoto: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  coverDecorCircle: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -60,
    top: -70,
  },
  coverOverlayBtn: {
    position: 'absolute',
    bottom: 10,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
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
});
