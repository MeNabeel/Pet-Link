import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, View, TouchableOpacity, Alert } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Box,
  VStack,
  HStack,
  UIText,
  Card,
  Badge,
  UIButton,
  UIInput,
  UISwitch,
  SkeletonBox,
  useUITheme,
} from './ui';

const ADDRESS_TYPES = ['Home', 'Work', 'Other'];

export default function AddressSelector({
  user,
  selectedAddressId,
  isManualMode,
  onSelectAddress,
  onUseManual,
}) {
  const { tokens } = useUITheme();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Inline new-address form state
  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [streetAddress, setStreetAddress] = useState('');
  const [apartment, setApartment] = useState('');
  const [city, setCity] = useState(user?.city || 'Lahore');
  const [province, setProvince] = useState(user?.province || 'Punjab');
  const [postalCode, setPostalCode] = useState('');
  const [addressType, setAddressType] = useState('Home');
  const [isDefault, setIsDefault] = useState(false);

  const userId = user?._id || user?.id;

  const getHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (userId) headers['x-requester-id'] = String(userId);
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;
    return headers;
  }, [userId, user?.token]);

  const fetchAddresses = useCallback(async () => {
    if (!userId) {
      setAddresses([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setFetchError('');
    try {
      const res = await fetch(`${API_URL}/api/addresses`, {
        headers: getHeaders(),
      });
      if (!res.ok) {
        throw new Error('Could not load saved addresses.');
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : Array.isArray(data?.addresses) ? data.addresses : [];
      setAddresses(list);

      // Auto-select default or first saved address if nothing selected and not explicitly manual
      if (list.length > 0 && !selectedAddressId && !isManualMode && onSelectAddress) {
        const preferred = list.find((a) => a.isDefault) || list[0];
        onSelectAddress(preferred);
      } else if (list.length === 0 && onUseManual) {
        onUseManual();
      }
    } catch (err) {
      setFetchError(err.message || 'Unable to load saved addresses.');
      if (onUseManual) onUseManual();
    } finally {
      setLoading(false);
    }
  }, [userId, getHeaders, selectedAddressId, isManualMode, onSelectAddress, onUseManual]);

  useEffect(() => {
    fetchAddresses();
  }, [fetchAddresses]);

  const handleCreateAddress = async () => {
    if (!fullName.trim() || !phone.trim() || !streetAddress.trim() || !city.trim()) {
      Alert.alert('Missing Fields', 'Please enter full name, phone number, street address, and city.');
      return;
    }
    const cleanPhoneDigits = phone.replace(/\D/g, '');
    if (cleanPhoneDigits.length < 7) {
      Alert.alert('Invalid Phone', 'Please enter a valid phone number.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/addresses`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          streetAddress: streetAddress.trim(),
          apartment: apartment.trim(),
          city: city.trim(),
          province: province.trim(),
          postalCode: postalCode.trim(),
          country: 'Pakistan',
          addressType,
          isDefault: isDefault || addresses.length === 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to save new address.');
      }

      const created = data.address || data;
      setAddresses((prev) => {
        const updatedPrev = created.isDefault ? prev.map((a) => ({ ...a, isDefault: false })) : prev;
        return [created, ...updatedPrev];
      });
      setShowAddForm(false);
      setStreetAddress('');
      setApartment('');
      setPostalCode('');
      setIsDefault(false);
      if (onSelectAddress) onSelectAddress(created);
    } catch (err) {
      Alert.alert('Address Error', err.message || 'Could not save address.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <VStack space="sm">
      <HStack justify="space-between" align="center">
        <UIText size="xs" bold tone="muted">DELIVERY ADDRESS</UIText>
        <HStack space="xs" align="center">
          {userId ? (
            <TouchableOpacity
              style={[
                styles.smallAction,
                { backgroundColor: tokens.primarySoft, borderColor: tokens.primaryBorder },
              ]}
              onPress={() => setShowAddForm((v) => !v)}
            >
              <Feather name={showAddForm ? 'x' : 'plus'} size={12} color={tokens.primary} />
              <UIText size="2xs" bold tone="primary">
                {showAddForm ? 'Cancel' : 'Add New'}
              </UIText>
            </TouchableOpacity>
          ) : null}
          {addresses.length > 0 ? (
            <TouchableOpacity
              style={[
                styles.smallAction,
                {
                  backgroundColor: isManualMode ? tokens.primary : tokens.surfaceSubtle,
                  borderColor: isManualMode ? tokens.primary : tokens.border,
                },
              ]}
              onPress={() => {
                setShowAddForm(false);
                if (onUseManual) onUseManual();
              }}
            >
              <Feather
                name="edit-3"
                size={12}
                color={isManualMode ? '#FFFFFF' : tokens.textSecondary}
              />
              <UIText size="2xs" bold tone={isManualMode ? 'inverse' : 'secondary'}>
                Manual
              </UIText>
            </TouchableOpacity>
          ) : null}
        </HStack>
      </HStack>

      {showAddForm ? (
        <Card p="md" variant="outline">
          <VStack space="sm">
            <UIText size="xs" bold tone="primary">Save a New Delivery Address</UIText>
            <UIInput
              label="Recipient Name"
              icon="user"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Full name"
            />
            <UIInput
              label="Phone Number"
              icon="phone"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              placeholder="03xxxxxxxxx"
            />
            <UIInput
              label="Street Address"
              icon="map-pin"
              value={streetAddress}
              onChangeText={setStreetAddress}
              placeholder="House #, Street, Sector / Block"
            />
            <HStack space="sm">
              <View style={{ flex: 1 }}>
                <UIInput
                  label="Apt / Floor"
                  value={apartment}
                  onChangeText={setApartment}
                  placeholder="Optional"
                />
              </View>
              <View style={{ flex: 1 }}>
                <UIInput
                  label="City"
                  value={city}
                  onChangeText={setCity}
                  placeholder="Lahore"
                />
              </View>
            </HStack>

            <HStack space="sm">
              <View style={{ flex: 1 }}>
                <UIInput
                  label="Province"
                  value={province}
                  onChangeText={setProvince}
                  placeholder="Punjab"
                />
              </View>
              <View style={{ flex: 1 }}>
                <UIInput
                  label="Postal Code"
                  keyboardType="number-pad"
                  value={postalCode}
                  onChangeText={setPostalCode}
                  placeholder="Optional"
                />
              </View>
            </HStack>

            <HStack space="xs">
              {ADDRESS_TYPES.map((type) => {
                const active = addressType === type;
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
                    onPress={() => setAddressType(type)}
                  >
                    <UIText size="2xs" bold tone={active ? 'inverse' : 'secondary'}>
                      {type}
                    </UIText>
                  </TouchableOpacity>
                );
              })}
            </HStack>

            <HStack justify="space-between" align="center">
              <UIText size="xs" tone="secondary">Set as default address</UIText>
              <UISwitch value={isDefault} onValueChange={setIsDefault} />
            </HStack>

            <UIButton
              title="Save & Select Address"
              size="sm"
              leftIcon="check"
              loading={saving}
              onPress={handleCreateAddress}
              fullWidth
            />
          </VStack>
        </Card>
      ) : null}

      {loading ? (
        <VStack space="xs">
          <SkeletonBox height={64} radius={12} />
        </VStack>
      ) : fetchError ? (
        <Box
          p="sm"
          rounded="md"
          style={{
            backgroundColor: tokens.warningSoft,
            borderWidth: 1,
            borderColor: tokens.warningBorder,
          }}
        >
          <HStack justify="space-between" align="center" space="sm">
            <UIText size="2xs" tone="warning" style={{ flex: 1 }}>
              {fetchError} Using manual entry below.
            </UIText>
            <TouchableOpacity onPress={fetchAddresses}>
              <UIText size="2xs" bold tone="primary">Retry</UIText>
            </TouchableOpacity>
          </HStack>
        </Box>
      ) : addresses.length > 0 ? (
        <VStack space="xs">
          {addresses.map((addr) => {
            const aid = String(addr.id || addr._id);
            const selected = !isManualMode && String(selectedAddressId || '') === aid;
            const fullStreet = addr.apartment
              ? `${addr.streetAddress}, ${addr.apartment}`
              : addr.streetAddress;

            return (
              <TouchableOpacity
                key={aid}
                activeOpacity={0.85}
                onPress={() => {
                  setShowAddForm(false);
                  if (onSelectAddress) onSelectAddress(addr);
                }}
                style={[
                  styles.addrCard,
                  {
                    backgroundColor: selected ? tokens.primarySoft : tokens.surfaceSubtle,
                    borderColor: selected ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <HStack space="sm" align="flex-start">
                  <View
                    style={[
                      styles.radioOuter,
                      { borderColor: selected ? tokens.primary : tokens.textMuted },
                    ]}
                  >
                    {selected ? (
                      <View style={[styles.radioInner, { backgroundColor: tokens.primary }]} />
                    ) : null}
                  </View>

                  <VStack space="xs" style={{ flex: 1 }}>
                    <HStack space="xs" align="center" wrap>
                      <UIText size="xs" bold numberOfLines={1}>{addr.fullName}</UIText>
                      <Badge label={addr.addressType || 'Home'} action="muted" />
                      {addr.isDefault ? <Badge label="Default" action="info" /> : null}
                    </HStack>
                    <UIText size="2xs" tone="secondary" numberOfLines={2}>
                      {fullStreet}, {addr.city}
                    </UIText>
                    <HStack space="xs" align="center">
                      <Feather name="phone" size={11} color={tokens.textMuted} />
                      <UIText size="2xs" tone="muted">{addr.phone}</UIText>
                    </HStack>
                  </VStack>
                </HStack>
              </TouchableOpacity>
            );
          })}
        </VStack>
      ) : (
        <UIText size="2xs" tone="muted">
          No saved addresses yet. Enter delivery details below or tap Add New to save one.
        </UIText>
      )}
    </VStack>
  );
}

const styles = StyleSheet.create({
  smallAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  typePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  addrCard: {
    padding: 11,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
});
