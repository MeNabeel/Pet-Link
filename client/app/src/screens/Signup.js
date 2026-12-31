import API_URL from '../config';
import React, { useState, useMemo, useEffect } from 'react';
import {
  StyleSheet, Text, View, Image, TextInput, TouchableOpacity,
  ScrollView, ActivityIndicator, Modal
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { validateStrongPassword } from '../utils/passwordPolicy';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
import { useUITheme, FeedbackBanner } from '../components/ui';

const PAKISTAN_CITIES = [
  'Lahore, Punjab',
  'DHA Phase 5, Lahore',
  'Gulberg, Lahore',
  'Model Town, Lahore',
  'Johar Town, Lahore',
  'Bahria Town, Lahore',
  'Karachi, Sindh',
  'DHA, Karachi',
  'Clifton, Karachi',
  'Gulshan-e-Iqbal, Karachi',
  'Islamabad, ICT',
  'F-7, Islamabad',
  'F-10, Islamabad',
  'E-11, Islamabad',
  'Rawalpindi, Punjab',
  'Bahria Town, Rawalpindi',
  'Faisalabad, Punjab',
  'Multan, Punjab',
  'Peshawar, KPK',
  'Quetta, Balochistan',
  'Sialkot, Punjab',
  'Gujranwala, Punjab',
  'Bahawalpur, Punjab',
  'Sargodha, Punjab',
  'Hyderabad, Sindh',
  'Abbottabad, KPK',
  'Gujrat, Punjab',
  'Jhelum, Punjab',
  'Sahiwal, Punjab',
  'Okara, Punjab',
  'Wah Cantt, Punjab',
  'Mardan, KPK',
  'Sukkur, Sindh',
  'Rahim Yar Khan, Punjab',
];

function generateStrongPassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const specials = '!@#$%&*';
  const all = upper + lower + digits + specials;
  const pick = (pool) => pool[Math.floor(Math.random() * pool.length)];

  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(specials),
    pick(specials),
  ];
  while (chars.length < 12) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export default function Signup({ onNavigateToLogin, onSignupSuccess }) {
  const { tokens } = useUITheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [showCitySuggestions, setShowCitySuggestions] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [termsVisible, setTermsVisible] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Brevo Email OTP verification step
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const citySuggestions = useMemo(() => {
    const q = address.trim().toLowerCase();
    if (!q) return [];
    return PAKISTAN_CITIES.filter(
      (c) => c.toLowerCase().includes(q) && c.toLowerCase() !== q
    ).slice(0, 5);
  }, [address]);

  const handleUseStrongPassword = () => {
    const strongPwd = generateStrongPassword();
    setPassword(strongPwd);
    setConfirmPassword(strongPwd);
    setShowPassword(true);
  };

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

  const handleRequestOtp = async () => {
    setError('');
    setSuccess('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/send-signup-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          acceptedTerms: true,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (data.retryAfterSeconds) setResendCooldown(Number(data.retryAfterSeconds));
        throw new Error(data.message || 'Could not send verification code.');
      }

      setMaskedEmail(data.maskedEmail || email.trim().toLowerCase());
      setResendCooldown(Number(data.cooldownSeconds || 45));
      setOtpStep(true);
      setOtpCode('');
      setSuccess(data.message || 'Verification code sent to your email.');
    } catch (err) {
      setError(err.message || 'Failed to send verification code. Check your connection.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    setError('');
    setSuccess('');

    const cleanedOtp = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanedOtp.length !== 6) {
      setError('Please enter the 6-digit verification code sent to your email.');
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
          role: 'user',
          password,
          acceptedTerms: true,
          otp: cleanedOtp,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || 'Registration failed');
      }

      setSuccess('Email verified & account created! Signing you in...');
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
    <ScrollView
      contentContainerStyle={[styles.container, { backgroundColor: tokens.bg }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.brandBanner, { backgroundColor: tokens.heroBg }]}>
        <Image source={require('../../assets/logo/logo.jpeg')} style={styles.logo} />
        <Text style={styles.brandTitle}>Create Pet Parent Account</Text>
        <Text style={styles.brandTagline}>One mobile app for all your pet’s care</Text>
      </View>

      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
        {error ? <FeedbackBanner type="error" text={error} style={{ marginBottom: 14 }} /> : null}

        {success ? <FeedbackBanner type="success" text={success} style={{ marginBottom: 14 }} /> : null}

        {otpStep ? (
          <View>
            <Text style={[styles.label, { color: tokens.text, fontSize: 15, fontWeight: '700', marginBottom: 4 }]}>
              Verify Your Email
            </Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 13, marginBottom: 16 }}>
              Enter the 6-digit code sent to {maskedEmail || email}
            </Text>

            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>6-Digit OTP Code</Text>
              <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
                <Feather name="key" size={15} color={tokens.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: tokens.text, letterSpacing: 6, fontSize: 18, fontWeight: '700' }]}
                  placeholder="000000"
                  placeholderTextColor={tokens.textMuted}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otpCode}
                  onChangeText={(t) => setOtpCode(t.replace(/\D/g, '').slice(0, 6))}
                  editable={!submitting}
                />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: tokens.primary, opacity: otpCode.length === 6 ? 1 : 0.65 }]}
              onPress={handleSubmit}
              disabled={submitting || otpCode.length !== 6}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Text style={styles.submitBtnText}>Verify &amp; Create Account</Text>
              )}
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 }}>
              <TouchableOpacity
                onPress={() => {
                  setOtpStep(false);
                  setError('');
                  setSuccess('');
                }}
                disabled={submitting}
              >
                <Text style={{ color: tokens.textSecondary, fontWeight: '600', fontSize: 13 }}>Edit Details</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleRequestOtp}
                disabled={submitting || resendCooldown > 0}
              >
                <Text style={{ color: resendCooldown > 0 ? tokens.textMuted : tokens.primary, fontWeight: '700', fontSize: 13 }}>
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
        <>
        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Full Name</Text>
          <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
            <Feather name="user" size={15} color={tokens.textMuted} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: tokens.text }]}
              placeholder="Enter full name"
              placeholderTextColor={tokens.textMuted}
              autoComplete="name"
              textContentType="name"
              value={name}
              onChangeText={setName}
              editable={!submitting}
            />
          </View>
        </View>

        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Email Address</Text>
          <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
            <Feather name="mail" size={15} color={tokens.textMuted} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: tokens.text }]}
              placeholder="name@example.com"
              placeholderTextColor={tokens.textMuted}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              editable={!submitting}
            />
          </View>
        </View>

        <View style={styles.row2}>
          <View style={[styles.formGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>Phone Number</Text>
            <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
              <Feather name="phone" size={15} color={tokens.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: tokens.text }]}
                placeholder="03xxxxxxxxx"
                placeholderTextColor={tokens.textMuted}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                value={phone}
                onChangeText={setPhone}
                editable={!submitting}
              />
            </View>
          </View>

          <View style={[styles.formGroup, { flex: 1 }]}>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>City / Address</Text>
            <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
              <Feather name="map-pin" size={15} color={tokens.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: tokens.text }]}
                placeholder="Type city..."
                placeholderTextColor={tokens.textMuted}
                value={address}
                onFocus={() => setShowCitySuggestions(true)}
                onChangeText={(txt) => {
                  setAddress(txt);
                  setShowCitySuggestions(true);
                }}
                editable={!submitting}
              />
            </View>
          </View>
        </View>

        {/* Live City / Area Suggestions Dropdown */}
        {showCitySuggestions && citySuggestions.length > 0 && (
          <View
            style={[
              styles.suggestionsBox,
              { backgroundColor: tokens.surface, borderColor: tokens.borderStrong },
            ]}
          >
            {citySuggestions.map((item, idx) => (
              <TouchableOpacity
                key={item}
                style={[
                  styles.suggestionRow,
                  idx < citySuggestions.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth || 1,
                    borderBottomColor: tokens.border,
                  },
                ]}
                onPress={() => {
                  setAddress(item);
                  setShowCitySuggestions(false);
                }}
              >
                <Feather name="map-pin" size={13} color={tokens.primary} />
                <Text style={[styles.suggestionText, { color: tokens.text }]}>{item}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Password with OS Strong Password Autofill + One-Tap Suggest Strong */}
        <View style={styles.formGroup}>
          <View style={styles.pwdLabelRow}>
            <Text style={[styles.label, { color: tokens.textSecondary, marginBottom: 0 }]}>Password</Text>
            <TouchableOpacity
              style={[styles.suggestBtn, { backgroundColor: tokens.primarySoft }]}
              onPress={handleUseStrongPassword}
              disabled={submitting}
            >
              <Feather name="key" size={11} color={tokens.primary} />
              <Text style={[styles.suggestBtnText, { color: tokens.primary }]}>Use Strong Password</Text>
            </TouchableOpacity>
          </View>
          <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
            <Feather name="lock" size={15} color={tokens.textMuted} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: tokens.text }]}
              placeholder="Enter strong password"
              placeholderTextColor={tokens.textMuted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              importantForAutofill="yes"
              passwordRules="minlength: 8; required: lower; required: upper; required: digit; required: special;"
              value={password}
              onChangeText={setPassword}
              editable={!submitting}
            />
            <TouchableOpacity
              style={styles.eyeBtn}
              onPress={() => setShowPassword(!showPassword)}
              disabled={submitting}
            >
              <Feather name={showPassword ? 'eye-off' : 'eye'} size={15} color={tokens.textMuted} />
            </TouchableOpacity>
          </View>
          {/* Hidden when empty; shows colored capsule bars + Bad / Good / Strong when typing */}
          <PasswordStrengthMeter password={password} />
        </View>

        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Confirm Password</Text>
          <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
            <Feather name="lock" size={15} color={tokens.textMuted} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: tokens.text }]}
              placeholder="Re-enter password"
              placeholderTextColor={tokens.textMuted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              editable={!submitting}
            />
          </View>
        </View>

        {/* Mandatory Terms & Privacy Checkbox */}
        <View style={[styles.termsBox, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.border }]}>
          <TouchableOpacity
            style={[
              styles.checkbox,
              { borderColor: tokens.borderStrong, backgroundColor: tokens.surface },
              acceptedTerms && { backgroundColor: tokens.primary, borderColor: tokens.primary },
            ]}
            onPress={() => setAcceptedTerms(!acceptedTerms)}
            disabled={submitting}
          >
            {acceptedTerms && <Feather name="check" size={12} color="#FFFFFF" />}
          </TouchableOpacity>
          <Text style={[styles.termsText, { color: tokens.textSecondary }]}>
            I agree to PetLink’s{' '}
            <Text style={[styles.termsLink, { color: tokens.primary }]} onPress={() => setTermsVisible(true)}>
              Terms of Service &amp; Privacy Policy
            </Text>
            .
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: tokens.primary }]}
          onPress={handleRequestOtp}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator size="small" color={COLORS.white} />
          ) : (
            <Text style={styles.submitBtnText}>Send Verification Code</Text>
          )}
        </TouchableOpacity>
        </>
        )}

        <TouchableOpacity style={styles.footerLink} onPress={onNavigateToLogin} disabled={submitting}>
          <Text style={[styles.footerLinkText, { color: tokens.textMuted }]}>
            Already have an account? <Text style={[styles.linkText, { color: tokens.primary }]}>Sign In Here</Text>
          </Text>
        </TouchableOpacity>
      </View>

      {/* Terms & Privacy Modal */}
      <Modal visible={termsVisible} transparent animationType="fade" onRequestClose={() => setTermsVisible(false)}>
        <View style={[styles.modalBackdrop, { backgroundColor: tokens.overlay }]}>
          <View style={[styles.modalCard, { backgroundColor: tokens.surface }]}>
            <View style={[styles.modalHead, { borderBottomColor: tokens.border }]}>
              <Text style={[styles.modalTitle, { color: tokens.text }]}>Terms &amp; Privacy Policy</Text>
              <TouchableOpacity onPress={() => setTermsVisible(false)}>
                <Feather name="x" size={20} color={tokens.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={[styles.modalSecTitle, { color: tokens.text }]}>1. Accurate Pet &amp; Contact Information</Text>
              <Text style={[styles.modalPara, { color: tokens.textSecondary }]}>
                Provide truthful vaccination records, medical notes, and contact details for all pet profiles, shelter bookings, and marketplace listings.
              </Text>
              <Text style={[styles.modalSecTitle, { color: tokens.text }]}>2. Shelter Boarding &amp; One-Pet Protection</Text>
              <Text style={[styles.modalPara, { color: tokens.textSecondary }]}>
                Pets booked into an active boarding stay lock to In Shelter status until check-out. Cancellations are allowed before check-in.
              </Text>
              <Text style={[styles.modalSecTitle, { color: tokens.text }]}>3. Data Security &amp; Privacy</Text>
              <Text style={[styles.modalPara, { color: tokens.textSecondary }]}>
                Passwords use bcrypt encryption and recovery OTP codes are SHA-256 hashed with a 10-minute expiry. GPS coordinates are used strictly to locate nearby clinics and shelters.
              </Text>
            </ScrollView>
            <View style={[styles.modalFoot, { borderTopColor: tokens.border, backgroundColor: tokens.surfaceSubtle }]}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { borderColor: tokens.borderStrong, backgroundColor: tokens.surface }]}
                onPress={() => setTermsVisible(false)}
              >
                <Text style={[styles.modalCancelText, { color: tokens.textSecondary }]}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalAcceptBtn, { backgroundColor: tokens.primary }]}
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
    alignItems: 'center',
    paddingBottom: 28,
  },
  brandBanner: {
    width: '100%',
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
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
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
  label: { fontSize: 12, fontWeight: '700', marginBottom: 5 },
  pwdLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  suggestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  suggestBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
  },
  inputIcon: { paddingLeft: 11 },
  input: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 9,
    fontSize: 13.5,
  },
  eyeBtn: { paddingHorizontal: 11, paddingVertical: 10 },
  suggestionsBox: {
    borderWidth: 1,
    borderRadius: 12,
    marginTop: -6,
    marginBottom: 12,
    overflow: 'hidden',
    elevation: 3,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  suggestionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  termsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  termsText: { flex: 1, fontSize: 12.5, lineHeight: 18 },
  termsLink: { fontWeight: '700', textDecorationLine: 'underline' },
  submitBtn: {
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  footerLink: { marginTop: 14, alignItems: 'center' },
  footerLinkText: { fontSize: 13, fontWeight: '500' },
  linkText: { fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '78%',
    borderRadius: 20,
    overflow: 'hidden',
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 16, fontWeight: '800' },
  modalBody: { padding: 16 },
  modalSecTitle: { fontSize: 13.5, fontWeight: '800', marginBottom: 4, marginTop: 8 },
  modalPara: { fontSize: 13, lineHeight: 19, marginBottom: 6 },
  modalFoot: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  modalCancelText: { fontSize: 13, fontWeight: '700' },
  modalAcceptBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  modalAcceptText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
