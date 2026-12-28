import API_URL from '@/config';
import React, { useState, useRef, useEffect } from 'react';
import {
  Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2,
  ArrowLeft, RefreshCw, ShieldCheck
} from 'lucide-react';
import { validateStrongPassword } from '../utils/passwordPolicy';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
import './ForgotPassword.css';

export default function ForgotPassword({ onNavigateToLogin, onBackToHome }) {
  const brandPanelRef = useRef(null);
  const otpInputRefs = useRef([]);

  const [step, setStep] = useState(1); // 1: Enter Email, 2: Enter 6-digit OTP + New Strong Password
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

  const handleBrandMouseMove = (e) => {
    const el = brandPanelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${xPct.toFixed(1)}%`);
    el.style.setProperty('--my', `${yPct.toFixed(1)}%`);
    el.style.setProperty('--tx', `${((xPct - 50) * 0.16).toFixed(1)}px`);
    el.style.setProperty('--ty', `${((yPct - 50) * 0.16).toFixed(1)}px`);
  };

  const handleBrandMouseLeave = () => {
    const el = brandPanelRef.current;
    if (!el) return;
    el.style.setProperty('--mx', '35%');
    el.style.setProperty('--my', '30%');
    el.style.setProperty('--tx', '0px');
    el.style.setProperty('--ty', '0px');
  };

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
        if (data.retryAfterSeconds) {
          setCooldown(data.retryAfterSeconds);
        }
        const detail = data.error && data.error !== data.message ? `${data.message}: ${data.error}` : data.message;
        throw new Error(detail || 'Verification code dispatch failed.');
      }

      setMaskedEmail(data.maskedEmail || cleanEmail);
      setCooldown(data.cooldownSeconds || 60);
      setOtpDigits(['', '', '', '', '', '']);
      setSuccess(data.message || 'Verification code sent! Check your inbox.');
      setStep(2);
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 120);
    } catch (err) {
      setError(err.message || 'Verification dispatch failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    await dispatchOtp();
  };

  const handleOtpChange = (index, rawValue) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    // Handle paste of multi-digit code
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((digit, i) => {
        next[i] = digit;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(pasted.length, 5);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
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
          newPassword
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Password reset operation failed.');
      }

      setSuccess('Password updated securely! Redirecting to Sign In...');
      setTimeout(() => {
        onNavigateToLogin();
      }, 1600);
    } catch (err) {
      setError(err.message || 'Reset failed. Please check your verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="forgot-split-container">
      {/* Left Interactive Branding Panel (Matches Login & Signup) */}
      <div
        ref={brandPanelRef}
        className="forgot-left-panel"
        onMouseMove={handleBrandMouseMove}
        onMouseLeave={handleBrandMouseLeave}
      >
        <div className="forgot-interactive-glow" aria-hidden="true" />
        <div className="forgot-interactive-orb" aria-hidden="true" />
        <div className="forgot-branding-wrapper">
          <img src="/logo/logo.jpeg" alt="PetLink Logo" className="forgot-branding-logo" />
          <h1 className="forgot-branding-title">PetLink</h1>
          <p className="forgot-branding-tagline">
            Secure account recovery with 6-digit verification and strong password protection.
          </p>
        </div>
      </div>

      {/* Right Recovery Card */}
      <div className="forgot-right-panel">
        <div className="forgot-card fade-in">
          <div className="forgot-top-links">
            <button
              type="button"
              className="forgot-back-btn"
              onClick={step === 2 ? () => { setStep(1); setError(''); setSuccess(''); } : (onBackToHome || onNavigateToLogin)}
            >
              <ArrowLeft size={14} />
              <span>{step === 2 ? 'Change Email' : 'Back'}</span>
            </button>
            <span className="forgot-step-pill">
              <ShieldCheck size={13} />
              <span>Step {step} of 2</span>
            </span>
          </div>

          <h2 className="forgot-title">
            {step === 1 ? 'Recover Password' : 'Verify & Set New Password'}
          </h2>
          <p className="forgot-subtitle">
            {step === 1
              ? 'Enter your registered email (or recovery email) to receive a 6-digit security code.'
              : `Enter the 6-digit code sent to ${maskedEmail || email} and choose a strong new password.`}
          </p>

          {error && (
            <div className="forgot-alert-error">
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="forgot-alert-success">
              <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              <span>{success}</span>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleSendOtp} className="forgot-form" noValidate>
              <div className="form-group">
                <label className="form-label" htmlFor="forgot-email">Email Address</label>
                <div className="input-wrapper">
                  <Mail className="input-icon-left" size={16} />
                  <input
                    type="email"
                    id="forgot-email"
                    className="form-control forgot-input"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary forgot-submit-btn"
                disabled={submitting}
              >
                {submitting ? 'Sending 6-Digit Code...' : 'Send Verification Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="forgot-form" noValidate>
              {/* 6-Box OTP Grid */}
              <div className="form-group">
                <div className="forgot-otp-header">
                  <label className="form-label">6-Digit Verification Code</label>
                  <button
                    type="button"
                    className="forgot-resend-btn"
                    disabled={cooldown > 0 || submitting}
                    onClick={dispatchOtp}
                  >
                    <RefreshCw size={12} />
                    <span>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}</span>
                  </button>
                </div>
                <div className="otp-boxes-row" role="group" aria-label="6-digit OTP code">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => { otpInputRefs.current[idx] = el; }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={6}
                      className="otp-digit-box"
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      disabled={submitting}
                      aria-label={`Digit ${idx + 1}`}
                    />
                  ))}
                </div>
              </div>

              {/* New Password + Confirm Password */}
              <div className="form-group">
                <div className="forgot-row-2">
                  <div>
                    <label className="form-label" htmlFor="new-password">New Password</label>
                    <div className="input-wrapper">
                      <Lock className="input-icon-left" size={15} />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="new-password"
                        className="form-control forgot-input-password"
                        placeholder="Strong password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        disabled={submitting}
                        required
                      />
                      <button
                        type="button"
                        className="input-icon-right"
                        onClick={() => setShowPassword(!showPassword)}
                        disabled={submitting}
                        title={showPassword ? 'Hide Password' : 'Show Password'}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="form-label" htmlFor="confirm-new-password">Confirm Password</label>
                    <div className="input-wrapper">
                      <Lock className="input-icon-left" size={15} />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="confirm-new-password"
                        className="form-control forgot-input"
                        placeholder="Re-enter password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        disabled={submitting}
                        required
                      />
                    </div>
                  </div>
                </div>
                <PasswordStrengthMeter password={newPassword} compact />
              </div>

              <button
                type="submit"
                className="btn btn-primary forgot-submit-btn"
                disabled={submitting}
              >
                {submitting ? 'Updating Password...' : 'Reset Password'}
              </button>
            </form>
          )}

          <p className="forgot-footer-link">
            Remember your password?
            <span className="forgot-link" onClick={onNavigateToLogin}>
              Sign In Here
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
