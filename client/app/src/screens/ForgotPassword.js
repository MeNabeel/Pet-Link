import API_URL from '../config';
import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet, Text, View, Image, TextInput, TouchableOpacity,
  ScrollView, ActivityIndicator
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { validateStrongPassword } from '../utils/passwordPolicy';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
import { useUITheme, FeedbackBanner } from '../components/ui';

export default function ForgotPassword({ onNavigateToLogin }) {
  const { tokens } = useUITheme();
  const otpRefs = useRef([]);
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const dispatchOtp = async () => {
    setError('');
    setSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setError('Please enter a valid registered or recovery email address.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.retryAfterSeconds) setCooldown(data.retryAfterSeconds);
        const detail = data.error && data.error !== data.message ? `${data.message}: ${data.error}` : data.message;
        throw new Error(detail || 'Verification code dispatch failed.');
      }

      setMaskedEmail(data.maskedEmail || cleanEmail);
      setCooldown(data.cooldownSeconds || 60);
      setOtpDigits(['', '', '', '', '', '']);
      setSuccess(data.message || '6-digit code sent! Check your email inbox.');
      setStep(2);
      setTimeout(() => otpRefs.current[0]?.focus(), 120);
    } catch (err) {
      setError(err.message || 'Recovery failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index, rawVal) => {
    const cleaned = rawVal.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((d, i) => { next[i] = d; });
      setOtpDigits(next);
      otpRefs.current[Math.min(pasted.length, 5)]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyPress = (index, e) => {
    if (e.nativeEvent.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleResetPassword = async () => {
    setError('');
    setSuccess('');

    const otpCode = otpDigits.join('');
    if (otpCode.length !== 6) {
      setError('Please enter the complete 6-digit verification code.');
      return;
    }

    const pwdErr = validateStrongPassword(newPassword);
    if (pwdErr) {
      setError(pwdErr);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New password and Confirm Password do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp: otpCode,
          newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Password reset failed');
      }

      setSuccess('Password updated securely! Redirecting to Sign In...');
      setTimeout(() => {
        onNavigateToLogin();
      }, 1500);
    } catch (err) {
      setError(err.message || 'Reset failed. Check your 6-digit code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: tokens.bg }]} showsVerticalScrollIndicator={false}>
      <View style={[styles.brandBanner, { backgroundColor: tokens.heroBg }]}>
        <Image source={require('../../assets/logo/logo.jpeg')} style={styles.logo} />
        <Text style={styles.brandTitle}>Recover Password</Text>
        <Text style={styles.brandTagline}>Step {step} of 2 • 6-Digit Email Verification</Text>
      </View>

      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
        <Text style={[styles.subtitle, { color: tokens.textMuted }]}>
          {step === 1
            ? 'Enter your registered email (or recovery email) to receive a 6-digit code.'
            : `Enter the 6-digit code sent to ${maskedEmail || email} and set a strong password.`}
        </Text>

        {error ? <FeedbackBanner type="error" text={error} style={{ marginBottom: 14 }} /> : null}

        {success ? <FeedbackBanner type="success" text={success} style={{ marginBottom: 14 }} /> : null}

        {step === 1 ? (
          <View>
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>Email Address</Text>
              <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
                <Feather name="mail" size={16} color={tokens.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: tokens.text }]}
                  placeholder="name@example.com"
                  placeholderTextColor={tokens.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                  editable={!submitting}
                />
              </View>
            </View>

            <TouchableOpacity style={[styles.submitBtn, { backgroundColor: tokens.primary }]} onPress={dispatchOtp} disabled={submitting}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>Send Verification Code</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            <View style={styles.otpHead}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>6-Digit Code</Text>
              <TouchableOpacity disabled={cooldown > 0 || submitting} onPress={dispatchOtp}>
                <Text style={[styles.resendText, { color: cooldown > 0 || submitting ? tokens.textMuted : tokens.primary }]}>
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.otpRow}>
              {otpDigits.map((digit, idx) => (
                <TextInput
                  key={idx}
                  ref={(el) => { otpRefs.current[idx] = el; }}
                  style={[
                    styles.otpBox,
                    {
                      backgroundColor: tokens.surfaceSubtle,
                      borderColor: digit ? tokens.primary : tokens.borderStrong,
                      color: tokens.text,
                    },
                  ]}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={digit}
                  onChangeText={(val) => handleOtpChange(idx, val)}
                  onKeyPress={(e) => handleOtpKeyPress(idx, e)}
                  editable={!submitting}
                />
              ))}
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>New Strong Password</Text>
              <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
                <Feather name="lock" size={15} color={tokens.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: tokens.text }]}
                  placeholder="Enter new strong password"
                  placeholderTextColor={tokens.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  editable={!submitting}
                />
                <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPassword(!showPassword)}>
                  <Feather name={showPassword ? 'eye-off' : 'eye'} size={15} color={tokens.textMuted} />
                </TouchableOpacity>
              </View>
              <PasswordStrengthMeter password={newPassword} />
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>Confirm New Password</Text>
              <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
                <Feather name="lock" size={15} color={tokens.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: tokens.text }]}
                  placeholder="Re-enter password"
                  placeholderTextColor={tokens.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  editable={!submitting}
                />
              </View>
            </View>

            <TouchableOpacity style={[styles.submitBtn, { backgroundColor: tokens.primary }]} onPress={handleResetPassword} disabled={submitting}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>Reset Password</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity style={styles.footerLink} onPress={onNavigateToLogin} disabled={submitting}>
          <Text style={[styles.footerLinkText, { color: tokens.textMuted }]}>
            Remember your password? <Text style={[styles.linkText, { color: tokens.primary }]}>Sign In Here</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#F1F5F9', alignItems: 'center', paddingBottom: 28 },
  brandBanner: {
    width: '100%',
    backgroundColor: '#0056B3',
    paddingTop: 28,
    paddingBottom: 40,
    alignItems: 'center',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  logo: {
    width: 70,
    height: 70,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.28)',
    marginBottom: 8,
  },
  brandTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  brandTagline: { fontSize: 12, color: '#DBEAFE', fontWeight: '600', marginTop: 2 },
  card: {
    width: '92%',
    maxWidth: 440,
    marginTop: -22,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 4,
  },
  subtitle: { fontSize: 13, color: COLORS.muted, marginBottom: 16, lineHeight: 19 },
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
  formGroup: { marginBottom: 14 },
  label: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 5 },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
  },
  inputIcon: { paddingLeft: 12 },
  input: { flex: 1, paddingVertical: 11, paddingHorizontal: 10, fontSize: 14, color: COLORS.dark },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  otpHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  resendText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  otpRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  otpBox: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.dark,
  },
  submitBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  footerLink: { marginTop: 16, alignItems: 'center' },
  footerLinkText: { fontSize: 13, color: COLORS.muted, fontWeight: '500' },
  linkText: { color: COLORS.primary, fontWeight: '700' },
});
