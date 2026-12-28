import API_URL from '@/config';
import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Shield,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Save
} from 'lucide-react';
import { validateStrongPassword } from '../utils/passwordPolicy';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
import './PreferencesSubpages.css';

const DEFAULT_PRIVACY_PREFS = {
  showPhoneOnListings: true,
  allowDirectMessages: true,
  showCityPublicly: true,
  trackActivityHistory: true
};

export default function PrivacySecurity({ user, onBack, onLogout }) {
  const userId = user?._id || user?.id || 'guest';
  const storageKey = `petlink_privacy_prefs_${userId}`;

  const [privacyPrefs, setPrivacyPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? { ...DEFAULT_PRIVACY_PREFS, ...JSON.parse(saved) } : DEFAULT_PRIVACY_PREFS;
    } catch {
      return DEFAULT_PRIVACY_PREFS;
    }
  });

  // Change Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);

  const [banner, setBanner] = useState(null); // { type: 'success' | 'error', text: string }

  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setBanner(null), 3500);
    return () => clearTimeout(t);
  }, [banner]);

  const togglePrivacy = (key) => {
    const next = { ...privacyPrefs, [key]: !privacyPrefs[key] };
    setPrivacyPrefs(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setBanner({ type: 'success', text: 'Privacy preference updated.' });
    } catch (err) {
      console.error('Error saving privacy preference:', err);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setBanner(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setBanner({ type: 'error', text: 'Please fill in all password fields.' });
      return;
    }
    const pwdErr = validateStrongPassword(newPassword);
    if (pwdErr) {
      setBanner({ type: 'error', text: pwdErr });
      return;
    }
    if (newPassword !== confirmPassword) {
      setBanner({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setSavingPwd(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/change-password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-requester-id': userId
        },
        body: JSON.stringify({
          userId,
          currentPassword,
          newPassword
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Unable to update password.');
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setBanner({ type: 'success', text: 'Password updated successfully.' });
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to update password.' });
    } finally {
      setSavingPwd(false);
    }
  };

  const privacyItems = [
    {
      key: 'showPhoneOnListings',
      label: 'Show Phone on Marketplace Listings',
      desc: 'Allow verified buyers and adopters to view your contact number.'
    },
    {
      key: 'allowDirectMessages',
      label: 'Allow Direct Pet Messages',
      desc: 'Let other PetLink members message you regarding your listed pets.'
    },
    {
      key: 'showCityPublicly',
      label: 'Display City & Province Publicly',
      desc: 'Help nearby adopters and clinics match you with local services.'
    },
    {
      key: 'trackActivityHistory',
      label: 'Recent Activity Tracking',
      desc: 'Display recent pet, clinic, and store activity on your dashboard.'
    }
  ];

  return (
    <div className="pref-page-shell fade-in">
      <div className="pref-page-header">
        <div className="pref-header-left">
          <button type="button" className="pref-back-btn" onClick={onBack} aria-label="Back to Profile">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2 className="pref-header-title">Privacy &amp; Security</h2>
            <p className="pref-header-sub">Update your password, control listing visibility, and manage your session.</p>
          </div>
        </div>
      </div>

      {banner && (
        <div className={`pref-status-banner ${banner.type}`} role="status">
          {banner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{banner.text}</span>
        </div>
      )}

      <div className="pref-two-col-grid">
        {/* Left Card: Change Password */}
        <section className="pref-section-card">
          <div className="pref-section-head">
            <div className="pref-section-icon" style={{ backgroundColor: 'rgba(139, 92, 246, 0.12)', color: '#7C3AED' }}>
              <Lock size={18} />
            </div>
            <div>
              <h3 className="pref-section-title">Change Password</h3>
              <p className="pref-section-sub">Keep your PetLink account protected with a strong password</p>
            </div>
          </div>

          <form className="sec-form" onSubmit={handlePasswordSubmit}>
            <div className="sec-field">
              <label className="sec-label">Current Password</label>
              <div className="sec-input-wrap">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  className="sec-input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                />
                <button
                  type="button"
                  className="sec-eye-btn"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label="Toggle current password visibility"
                >
                  {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="sec-field">
              <label className="sec-label">New Password</label>
              <div className="sec-input-wrap">
                <input
                  type={showNew ? 'text' : 'password'}
                  className="sec-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="8+ chars with A-Z, a-z, 0-9 & !@#"
                />
                <button
                  type="button"
                  className="sec-eye-btn"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label="Toggle new password visibility"
                >
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <PasswordStrengthMeter password={newPassword} compact />
            </div>

            <div className="sec-field">
              <label className="sec-label">Confirm New Password</label>
              <div className="sec-input-wrap">
                <input
                  type={showNew ? 'text' : 'password'}
                  className="sec-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                />
              </div>
            </div>

            <button
              type="submit"
              className="pref-btn-primary"
              disabled={savingPwd}
              style={{ alignSelf: 'flex-start', marginTop: '4px' }}
            >
              <Save size={14} />
              <span>{savingPwd ? 'Updating Password...' : 'Update Password'}</span>
            </button>
          </form>
        </section>

        {/* Right Card: Privacy Controls & Session */}
        <section className="pref-section-card">
          <div className="pref-section-head">
            <div className="pref-section-icon" style={{ backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#059669' }}>
              <Shield size={18} />
            </div>
            <div>
              <h3 className="pref-section-title">Privacy Controls</h3>
              <p className="pref-section-sub">Control what other PetLink users can see</p>
            </div>
          </div>

          <div className="pref-toggle-list">
            {privacyItems.map((item) => (
              <div key={item.key} className="pref-toggle-row">
                <div className="pref-toggle-info">
                  <span className="pref-toggle-label">{item.label}</span>
                  <span className="pref-toggle-desc">{item.desc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(privacyPrefs[item.key])}
                  className={`pref-switch ${privacyPrefs[item.key] ? 'on' : ''}`}
                  onClick={() => togglePrivacy(item.key)}
                >
                  <span className="pref-switch-thumb" />
                </button>
              </div>
            ))}
          </div>

          <div className="sec-session-box">
            <div>
              <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0F172A' }}>
                Signed in as {user?.email || 'PetLink Member'}
              </div>
              <div style={{ fontSize: '11px', color: '#059669', fontWeight: 600 }}>
                Encrypted session active on this browser
              </div>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #FECACA', backgroundColor: '#FEF2F2', color: '#DC2626', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
              >
                <LogOut size={13} />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
