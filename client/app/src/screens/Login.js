import API_URL from '../config';
import React, { useState } from 'react';
import {
  StyleSheet, Text, View, Image, TextInput, TouchableOpacity,
  ScrollView, ActivityIndicator
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { useUITheme, FeedbackBanner } from '../components/ui';

export default function Login({ onNavigateToSignup, onNavigateToForgot, onLoginSuccess }) {
  const { tokens } = useUITheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validateForm = () => {
    if (!email.trim() || !password) {
      return 'Please enter both email and password.';
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters.';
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
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Authentication failed');
      }

      // Mobile App is strictly for Pet Parent (user) accounts only
      if (data.role === 'admin' || data.role === 'shelter_provider') {
        setError(
          'PetLink Mobile App is exclusively for Pet Parents. Please sign in on the PetLink Web Portal (pet-link-ashen.vercel.app) for Admin or Shelter Provider accounts.'
        );
        return;
      }

      setSuccess(`Welcome back, ${data.name}!`);
      if (onLoginSuccess) {
        setTimeout(() => {
          onLoginSuccess(data);
        }, 900);
      }
    } catch (err) {
      setError(err.message || 'Network error. Please check your internet connection.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: tokens.bg }]} showsVerticalScrollIndicator={false}>
      {/* PetLink Blue Brand Hero */}
      <View style={[styles.brandBanner, { backgroundColor: tokens.heroBg }]}>
        <Image source={require('../../assets/logo/logo.jpeg')} style={styles.logo} />
        <Text style={styles.brandTitle}>PetLink</Text>
        <Text style={styles.brandTagline}>Pet Parent Mobile Companion</Text>
      </View>

      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
        <Text style={[styles.title, { color: tokens.text }]}>Welcome back</Text>
        <Text style={[styles.subtitle, { color: tokens.textMuted }]}>
          Log in to manage your pets, shelter stays, nearby vets, and orders.
        </Text>

        {error ? <FeedbackBanner type="error" text={error} style={{ marginBottom: 14 }} /> : null}

        {success ? <FeedbackBanner type="success" text={success} style={{ marginBottom: 14 }} /> : null}

        {/* Email Field */}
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

        {/* Password Field */}
        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Password</Text>
          <View style={[styles.inputWrapper, { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong }]}>
            <Feather name="lock" size={16} color={tokens.textMuted} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: tokens.text }]}
              placeholder="Enter your password"
              placeholderTextColor={tokens.textMuted}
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
              <Feather name={showPassword ? 'eye-off' : 'eye'} size={16} color={tokens.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={styles.forgotWrap}
          onPress={onNavigateToForgot}
          disabled={submitting}
        >
          <Text style={[styles.forgotText, { color: tokens.primary }]}>Forgot Password?</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.submitBtn, { backgroundColor: tokens.primary }]} onPress={handleSubmit} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.submitBtnText}>Sign In</Text>
          )}
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: tokens.border }]} />
          <Text style={[styles.dividerText, { color: tokens.textMuted }]}>OR</Text>
          <View style={[styles.dividerLine, { backgroundColor: tokens.border }]} />
        </View>

        <TouchableOpacity
          style={[styles.outlineBtn, { borderColor: tokens.primary }]}
          onPress={onNavigateToSignup}
          disabled={submitting}
        >
          <Text style={[styles.outlineBtnText, { color: tokens.primary }]}>Create Pet Parent Account</Text>
        </TouchableOpacity>
      </View>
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
    paddingTop: 34,
    paddingBottom: 46,
    alignItems: 'center',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.28)',
    marginBottom: 10,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.6,
  },
  brandTagline: {
    fontSize: 12.5,
    color: '#DBEAFE',
    fontWeight: '600',
    marginTop: 2,
  },
  card: {
    width: '92%',
    maxWidth: 430,
    marginTop: -26,
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.dark,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 4,
    marginBottom: 18,
    lineHeight: 18,
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    padding: 11,
    borderRadius: 12,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: '#DC2626',
    fontSize: 12.5,
    fontWeight: '500',
    lineHeight: 18,
  },
  successAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
    borderWidth: 1,
    padding: 11,
    borderRadius: 12,
    marginBottom: 14,
  },
  successText: {
    flex: 1,
    color: '#16A34A',
    fontSize: 12.5,
    fontWeight: '600',
  },
  formGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
  },
  inputIcon: {
    paddingLeft: 13,
  },
  input: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    fontSize: 14,
    color: COLORS.dark,
  },
  eyeBtn: {
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  forgotWrap: {
    alignSelf: 'flex-end',
    marginBottom: 16,
  },
  forgotText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  submitBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    paddingHorizontal: 10,
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
  outlineBtn: {
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '700',
  },
});
