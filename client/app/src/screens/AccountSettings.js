import React, { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Alert } from 'react-native';
import DatePickerField from '../components/DatePickerField';
import {
  Box,
  VStack,
  HStack,
  UIText,
  Card,
  UIButton,
  UIInput,
  ScreenHeader,
  FeedbackBanner,
  useUITheme,
} from '../components/ui';

export default function AccountSettings({ user, onSave, onCancel }) {
  const { tokens } = useUITheme();
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [recoveryEmail, setRecoveryEmail] = useState(user?.recoveryEmail || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [gender, setGender] = useState(user?.gender || 'male');
  const [dob, setDob] = useState(user?.dob || '');
  const [address, setAddress] = useState(user?.address || '');
  const [city, setCity] = useState(user?.city || '');
  const [province, setProvince] = useState(user?.province || '');
  const [country, setCountry] = useState(user?.country || 'Pakistan');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const validateAndSubmit = async () => {
    setErrorMsg('');
    if (!name.trim()) {
      Alert.alert('Required', 'Full Name is required.');
      return;
    }

    if (recoveryEmail.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(recoveryEmail.trim())) {
        Alert.alert('Invalid Email', 'Please enter a valid recovery email address.');
        return;
      }
    }

    if (phone.trim()) {
      const pkPhoneRegex = /^((\+92)|(0092))?\s?3\d{2}\s?\d{7}$|^03\d{9}$/;
      if (!pkPhoneRegex.test(phone.replace(/[\s-]/g, ''))) {
        Alert.alert('Invalid Phone', 'Please enter a valid Pakistani mobile number (e.g. 03001234567).');
        return;
      }
    }

    setSaving(true);
    try {
      const result = await onSave({
        ...user,
        name: name.trim(),
        username: username.trim(),
        recoveryEmail: recoveryEmail.trim(),
        phone: phone.trim(),
        gender,
        dob: dob.trim(),
        address: address.trim(),
        city: city.trim(),
        province: province.trim(),
        country: country.trim(),
        bio: bio.trim(),
      });
      if (result && result.ok === false) {
        setErrorMsg(result.error || 'Could not save profile changes.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box flex={1} bg="bg">
      <ScreenHeader
        title="Account Settings"
        subtitle="Update your personal & recovery profile"
        onBack={onCancel}
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <VStack space="md">
          {errorMsg ? (
            <FeedbackBanner type="error" text={errorMsg} onDismiss={() => setErrorMsg('')} />
          ) : null}

          <Card p="lg">
            <VStack space="md">
              <UIInput label="Full Name" icon="user" value={name} onChangeText={setName} placeholder="Full Name" editable={!saving} />
              <UIInput label="Username" icon="at-sign" value={username} onChangeText={setUsername} placeholder="username" autoCapitalize="none" editable={!saving} />
              <UIInput label="Registered Email (Read-only)" icon="mail" value={user?.email || ''} editable={false} />
              <UIInput label="Recovery Email (Optional)" icon="shield" value={recoveryEmail} onChangeText={setRecoveryEmail} placeholder="backup@example.com" keyboardType="email-address" autoCapitalize="none" editable={!saving} />
              <UIInput label="Phone Number" icon="phone" value={phone} onChangeText={setPhone} placeholder="03xxxxxxxxx" keyboardType="phone-pad" editable={!saving} />

              {/* Gender Selector */}
              <VStack space="xs">
                <UIText size="xs" bold tone="secondary">Gender</UIText>
                <HStack space="sm">
                  {['male', 'female', 'other'].map((g) => {
                    const active = String(gender).toLowerCase() === g;
                    return (
                      <TouchableOpacity
                        key={g}
                        style={[
                          styles.genderBtn,
                          {
                            backgroundColor: active ? tokens.primarySoft : tokens.surfaceSubtle,
                            borderColor: active ? tokens.primary : tokens.border,
                          },
                        ]}
                        onPress={() => setGender(g)}
                        disabled={saving}
                      >
                        <UIText size="xs" bold tone={active ? 'primary' : 'secondary'}>
                          {g.charAt(0).toUpperCase() + g.slice(1)}
                        </UIText>
                      </TouchableOpacity>
                    );
                  })}
                </HStack>
              </VStack>

              <DatePickerField
                label="Date of Birth"
                value={dob}
                onChange={setDob}
                maxDate={new Date()}
                placeholder="Select date of birth"
                allowClear
              />

              <UIInput label="Street Address" icon="map-pin" value={address} onChangeText={setAddress} placeholder="House #, Street, Area" editable={!saving} />

              <HStack space="sm">
                <View style={{ flex: 1 }}>
                  <UIInput label="City" value={city} onChangeText={setCity} placeholder="Lahore" editable={!saving} />
                </View>
                <View style={{ flex: 1 }}>
                  <UIInput label="Province" value={province} onChangeText={setProvince} placeholder="Punjab" editable={!saving} />
                </View>
              </HStack>

              <UIInput label="Country" value={country} onChangeText={setCountry} placeholder="Pakistan" editable={!saving} />
              <UIInput label="Short Bio" icon="edit-3" value={bio} onChangeText={setBio} placeholder="Tell others about your pets..." editable={!saving} />

              <HStack space="sm" style={{ marginTop: 6 }}>
                <UIButton title="Cancel" action="secondary" onPress={onCancel} style={{ flex: 1 }} disabled={saving} />
                <UIButton title="Save Changes" leftIcon="check" loading={saving} onPress={validateAndSubmit} style={{ flex: 1.4 }} />
              </HStack>
            </VStack>
          </Card>
        </VStack>
      </ScrollView>
    </Box>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 32,
  },
  genderBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
  },
});
