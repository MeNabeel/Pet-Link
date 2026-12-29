import API_URL from '../config';
import React, { useState } from 'react';
import {
  StyleSheet, Text, View, Image, TextInput, TouchableOpacity,
  ScrollView, ActivityIndicator, Modal
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { validateStrongPassword } from '../utils/passwordPolicy';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';

export default function Signup({ onNavigateToLogin, onSignupSuccess }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [termsVisible, setTermsVisible] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validateForm = () => {
    if (!name.trim() || !email.trim() || !phone.trim() || !address.trim() || !password || !confirmPassword) {
      return 'All fields are required for registration.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return 'Please enter a valid email address.';
    }

    const pkPhoneRegex = /^((\+92)|(0092))?\s?3\d{2}\s?\d{7}$|^03\d{9}$/;
    if (!pkPhoneRegex.test(phone.replace(/[\s-]/g, ''))) {
      return 'Please enter a valid Pakistani mobile number (e.g. 03001234567).';
    }

    const pwdErr = validateStrongPassword(password);
    if (pwdErr) return pwdErr;

    if (password !== confirmPassword) {
      return 'Password and Confirm Password do not match.';
    }

    if (!acceptedTerms) {
      return 'You must agree to PetLink’s Terms of Service & Privacy Policy.';
    }

    return null;
  };

  const handleSubmit = async () => {
    setError('');
    setSuccess('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          address: address.trim(),
          role: 'user', // Strictly Pet Parent account on Mobile App
          password,
          acceptedTerms: true,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Registration failed');
      }

      setSuccess('Account created! Signing you in...');
      if (onSignupSuccess) {
        setTimeout(() => {
          onSignupSuccess(data);
        }, 1000);
      }
    } catch (err) {
      setError(err.message || 'Registration failed. Check your connection.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.brandBanner}>
        <Image source={require('../../assets/logo/logo.jpeg')} style={styles.logo} />
        <Text style={styles.brandTitle}>Create Pet Parent Account</Text>
        <Text style={styles.brandTagline}>One mobile app for all your pet’s care</Text>
      </View>

      <View style={styles.card}>
        {error ? (
          <View style={styles.errorAlert}>
            <Feather name="alert-circle" size={16} color="#DC2626" style={{ marginTop: 1 }} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {success ? (
          <View style={styles.successAlert}>
            <Feather name="check-circle" size={16} color="#16A34A" style={{ marginTop: 1 }} />
            <Text style={styles.successText}>{success}</Text>
          </View>
        ) : null}

        <View style={styles.formGroup}>
          <Text style={styles.label}>Full Name</Text>
          <View style={styles.inputWrapper}>
            <Feather name="user" size={15} color={COLORS.muted} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Enter full name"
              placeholderTextColor={COLORS.muted}
              value={name}
              onChangeText={setName}
              editable={!submitting}
            />
          </View>
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Email Address</Text>
          <View style={styles.inputWrapper}>
            <Feather name="mail" size={15} color={COLORS.muted} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="name@example.com"
              placeholderTextColor={COLORS.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              editable={!submitting}
            />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={[styles.formGroup, { flex: 1 }]}>
            <Text style={styles.label}>Phone Number</Text>
            <View style={styles.inputWrapper}>
              <Feather name="phone" size={15} color={COLORS.muted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="03xxxxxxxxx"
                placeholderTextColor={COLORS.muted}
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                editable={!submitting}
              />
            </View>
          </View>

          <View style={[styles.formGroup, { flex: 1 }]}>
            <Text style={styles.label}>City / Address</Text>
            <View style={styles.inputWrapper}>
              <Feather name="map-pin" size={15} color={COLORS.muted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Lahore, PK"
                placeholderTextColor={COLORS.muted}
                value={address}
                onChangeText={setAddress}
                editable={!submitting}
              />
            </View>
          </View>
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Strong Password</Text>
          <View style={styles.inputWrapper}>
            <Feather name="lock" size={15} color={COLORS.muted} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="8+ chars, A-Z, a-z, 0-9, !@#"
              placeholderTextColor={COLORS.muted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              value={password}
              onChangeText={setPassword}
              editable={!submitting}
            />
            <TouchableOpacity
              style={styles.eyeBtn}
              onPress={() => setShowPassword(!showPassword)}
              disabled={submitting}
            >
              <Feather name={showPassword ? 'eye-off' : 'eye'} size={15} color={COLORS.muted} />
            </TouchableOpacity>
          </View>
          <PasswordStrengthMeter password={password} />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Confirm Password</Text>
          <View style={styles.inputWrapper}>
            <Feather name="lock" size={15} color={COLORS.muted} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Re-enter password"
              placeholderTextColor={COLORS.muted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              editable={!submitting}
            />
          </View>
        </View>

        {/* Mandatory Terms & Privacy Checkbox */}
        <View style={styles.termsBox}>
          <TouchableOpacity
            style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}
            onPress={() => setAcceptedTerms(!acceptedTerms)}
            disabled={submitting}
          >
            {acceptedTerms && <Feather name="check" size={12} color="#FFFFFF" />}
          </TouchableOpacity>
          <Text style={styles.termsText}>
            I agree to PetLink’s{' '}
            <Text style={styles.termsLink} onPress={() => setTermsVisible(true)}>
              Terms of Service &amp; Privacy Policy
            </Text>
            .
          </Text>
        </View>

        <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator size="small" color={COLORS.white} />
          ) : (
            <Text style={styles.submitBtnText}>Create Account</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.footerLink} onPress={onNavigateToLogin} disabled={submitting}>
          <Text style={styles.footerLinkText}>
            Already have an account? <Text style={styles.linkText}>Sign In Here</Text>
          </Text>
        </TouchableOpacity>
      </View>

      {/* Terms & Privacy Modal */}
      <Modal visible={termsVisible} transparent animationType="fade" onRequestClose={() => setTermsVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Terms &amp; Privacy Policy</Text>
              <TouchableOpacity onPress={() => setTermsVisible(false)}>
                <Feather name="x" size={20} color="#475569" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.modalSecTitle}>1. Accurate Pet &amp; Contact Information</Text>
              <Text style={styles.modalPara}>
                Provide truthful vaccination records, medical notes, and contact details for all pet profiles, shelter bookings, and marketplace listings.
              </Text>
              <Text style={styles.modalSecTitle}>2. Shelter Boarding &amp; One-Pet Protection</Text>
              <Text style={styles.modalPara}>
                Pets booked into an active boarding stay lock to In Shelter status until check-out. Cancellations are allowed before check-in.
              </Text>
              <Text style={styles.modalSecTitle}>3. Data Security &amp; Privacy</Text>
              <Text style={styles.modalPara}>
                Passwords use bcrypt encryption and recovery OTP codes are SHA-256 hashed with a 10-minute expiry. GPS coordinates are used strictly to locate nearby clinics and shelters.
              </Text>
            </ScrollView>
            <View style={styles.modalFoot}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setTermsVisible(false)}>
                <Text style={styles.modalCancelText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalAcceptBtn}
                onPress={() => {
                  setAcceptedTerms(true);
                  setTermsVisible(false);
                }}
              >
                <Text style={styles.modalAcceptText}>I Understand &amp; Accept</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    paddingBottom: 28,
  },
  brandBanner: {
    width: '100%',
    backgroundColor: '#0056B3',
    paddingTop: 26,
    paddingBottom: 38,
    alignItems: 'center',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.28)',
    marginBottom: 8,
  },
  brandTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  brandTagline: {
    fontSize: 12,
    color: '#DBEAFE',
    fontWeight: '600',
    marginTop: 2,
  },
  card: {
    width: '92%',
    maxWidth: 440,
    marginTop: -22,
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  errorAlert: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorText: { flex: 1, color: '#DC2626', fontSize: 12.5, fontWeight: '500' },
  successAlert: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
    borderWidth: 1,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  successText: { flex: 1, color: '#16A34A', fontSize: 12.5, fontWeight: '600' },
  row2: { flexDirection: 'row', gap: 10 },
  formGroup: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 5 },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
  },
  inputIcon: { paddingLeft: 11 },
  input: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 9,
    fontSize: 13.5,
    color: COLORS.dark,
  },
  eyeBtn: { paddingHorizontal: 11, paddingVertical: 10 },
  termsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  termsText: { flex: 1, fontSize: 12.5, color: '#334155', lineHeight: 18 },
  termsLink: { color: COLORS.primary, fontWeight: '700', textDecorationLine: 'underline' },
  submitBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  footerLink: { marginTop: 14, alignItems: 'center' },
  footerLinkText: { fontSize: 13, color: COLORS.muted, fontWeight: '500' },
  linkText: { color: COLORS.primary, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '78%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  modalBody: { padding: 16 },
  modalSecTitle: { fontSize: 13.5, fontWeight: '800', color: '#0F172A', marginBottom: 4, marginTop: 8 },
  modalPara: { fontSize: 13, color: '#475569', lineHeight: 19, marginBottom: 6 },
  modalFoot: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  modalCancelText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  modalAcceptBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  modalAcceptText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
