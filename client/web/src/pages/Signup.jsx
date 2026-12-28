import API_URL from '@/config';
import React, { useState, useRef } from 'react';
import { Mail, Lock, User, Phone, MapPin, Eye, EyeOff, AlertCircle, CheckCircle2, ArrowLeft, Shield, ChevronDown } from 'lucide-react';
import { safeSetUserStorage } from '../utils/storage';
import './Signup.css';

export default function Signup({ initialRole = 'user', onNavigateToLogin, onBackToHome, onSignupSuccess }) {
  const brandPanelRef = useRef(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [role, setRole] = useState(initialRole || 'user');
  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

  const validateForm = () => {
    if (!name || !email || !phone || !address || !role || !password) {
      return 'All fields are required for registration.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return 'Please enter a valid email address.';
    }

    if (password.length < 6) {
      return 'Password must be at least 6 characters.';
    }

    const pkPhoneRegex = /^((\+92)|(0092))?\s?3\d{2}\s?\d{7}$|^03\d{9}$/;
    if (!pkPhoneRegex.test(phone.replace(/[\s-]/g, ''))) {
      return 'Please enter a valid Pakistani mobile number (e.g., 03001234567).';
    }

    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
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
        body: JSON.stringify({ name, email, phone, address, role, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Registration failed');
      }

      setSuccess('Account created successfully! Auto-authenticating...');
      safeSetUserStorage(data);

      if (onSignupSuccess) {
        setTimeout(() => {
          onSignupSuccess(data);
        }, 1500);
      }
    } catch (err) {
      setError(err.message || 'Registration failed. Network error or server inactive.');
    } finally {
      setSubmitting(false);
    }
  };

  const roles = [
    { label: 'User', value: 'user' },
    { label: 'Shelter Provider', value: 'shelter_provider' },
    { label: 'Administrator', value: 'admin' },
  ];

  return (
    <div className="signup-split-container">
      {/* Left Interactive Branding Panel */}
      <div
        ref={brandPanelRef}
        className="signup-left-panel"
        onMouseMove={handleBrandMouseMove}
        onMouseLeave={handleBrandMouseLeave}
      >
        <div className="signup-interactive-glow" aria-hidden="true" />
        <div className="signup-interactive-orb" aria-hidden="true" />
        <div className="signup-branding-wrapper">
          <img src="/logo/logo.jpeg" alt="PetLink Logo" className="signup-branding-logo" />
          <h1 className="signup-branding-title">PetLink</h1>
          <p className="signup-branding-tagline">
            Bringing paws and people together, one click at a time.
          </p>
        </div>
      </div>

      {/* Right Panel form — compact & non-scrollable */}
      <div className="signup-right-panel">
        <div className="signup-card fade-in">
          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              className="signup-back-btn"
            >
              <ArrowLeft size={14} />
              <span>Back to Home</span>
            </button>
          )}
          <h2 className="signup-title-h2">Create Account</h2>
          <p className="signup-desc">Join PetLink in seconds</p>

          {error && (
            <div className="signup-alert-error">
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="signup-alert-success">
              <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="signup-form-compact" noValidate>
            {/* Row 1: Full Name & Email */}
            <div className="signup-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="name">Full Name</label>
                <div className="input-wrapper">
                  <User className="input-icon-left" size={16} />
                  <input 
                    type="text" 
                    id="name"
                    className="form-control signup-input"
                    placeholder="Enter full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="email">Email Address</label>
                <div className="input-wrapper">
                  <Mail className="input-icon-left" size={16} />
                  <input 
                    type="email" 
                    id="email"
                    className="form-control signup-input"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Row 2: Phone & City/Address */}
            <div className="signup-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="phone">Phone Number</label>
                <div className="input-wrapper">
                  <Phone className="input-icon-left" size={16} />
                  <input 
                    type="tel" 
                    id="phone"
                    className="form-control signup-input"
                    placeholder="03xxxxxxxxx"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="address">City / Address</label>
                <div className="input-wrapper">
                  <MapPin className="input-icon-left" size={16} />
                  <input 
                    type="text" 
                    id="address"
                    className="form-control signup-input"
                    placeholder="e.g. Lahore, PK"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Account Role Dropdown (Default: User) */}
            <div className="form-group">
              <label className="form-label" htmlFor="role">Account Role</label>
              <div className="input-wrapper">
                <Shield className="input-icon-left" size={16} />
                <select
                  id="role"
                  className="form-control signup-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  disabled={submitting}
                >
                  {roles.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="signup-select-chevron" size={16} />
              </div>
            </div>

            {/* Row 4: Password */}
            <div className="form-group">
              <label className="form-label" htmlFor="password">Password</label>
              <div className="input-wrapper">
                <Lock className="input-icon-left" size={16} />
                <input 
                  type={showPassword ? "text" : "password"} 
                  id="password"
                  className="form-control signup-input-password"
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button 
              type="submit" 
              className="btn btn-primary signup-submit-btn"
              disabled={submitting}
            >
              {submitting ? 'Registering Account...' : 'Create Account'}
            </button>
          </form>

          <p className="signup-footer-link">
            Already have an account? 
            <span className="signup-link" onClick={onNavigateToLogin}>
              Sign In Here
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
