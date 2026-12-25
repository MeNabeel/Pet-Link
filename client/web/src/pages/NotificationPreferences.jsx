import React, { useState, useEffect } from 'react';
import { ArrowLeft, Bell, Mail, CheckCircle2, Save, RotateCcw } from 'lucide-react';
import './PreferencesSubpages.css';

const DEFAULT_NOTIF_PREFS = {
  orderUpdates: true,
  vaccinationReminders: true,
  marketplaceMessages: true,
  shelterAlerts: true,
  promotionalOffers: false,
  inAppAlerts: true,
  emailDigest: true,
  soundEffects: true,
  quietHours: false
};

export default function NotificationPreferences({ user, onBack }) {
  const userId = user?._id || user?.id || 'guest';
  const storageKey = `petlink_notif_prefs_${userId}`;

  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? { ...DEFAULT_NOTIF_PREFS, ...JSON.parse(saved) } : DEFAULT_NOTIF_PREFS;
    } catch {
      return DEFAULT_NOTIF_PREFS;
    }
  });

  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (!savedNotice) return undefined;
    const t = setTimeout(() => setSavedNotice(''), 2600);
    return () => clearTimeout(t);
  }, [savedNotice]);

  const togglePref = (key) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs));
      setSavedNotice('Notification preferences saved successfully.');
    } catch (err) {
      console.error('Error saving notification preferences:', err);
    }
  };

  const handleReset = () => {
    setPrefs(DEFAULT_NOTIF_PREFS);
    try {
      localStorage.setItem(storageKey, JSON.stringify(DEFAULT_NOTIF_PREFS));
      setSavedNotice('Preferences restored to recommended defaults.');
    } catch (err) {
      console.error('Error resetting notification preferences:', err);
    }
  };

  const alertCategories = [
    {
      key: 'orderUpdates',
      label: 'Order & Payment Updates',
      desc: 'Safepay confirmations, Cash on Delivery receipts, and shipping status updates.'
    },
    {
      key: 'vaccinationReminders',
      label: 'Pet Vaccination Reminders',
      desc: 'Upcoming vaccine due alerts and preventive health reminders for your pets.'
    },
    {
      key: 'marketplaceMessages',
      label: 'Marketplace & Pet Messages',
      desc: 'Direct inquiries from buyers, adopters, and pet owners.'
    },
    {
      key: 'shelterAlerts',
      label: 'Shelter Boarding Alerts',
      desc: 'Booking confirmations, check-in status, and shelter replies.'
    },
    {
      key: 'promotionalOffers',
      label: 'Store Discounts & Offers',
      desc: 'Seasonal deals and new pet care product launches.'
    }
  ];

  const deliveryChannels = [
    {
      key: 'inAppAlerts',
      label: 'In-App Notification Bell',
      desc: 'Show live unread badge and alerts in your PetLink top header.'
    },
    {
      key: 'emailDigest',
      label: 'Email Notifications',
      desc: `Send important receipts and security notices to ${user?.email || 'your email'}.`
    },
    {
      key: 'soundEffects',
      label: 'Message Notification Sound',
      desc: 'Play a subtle chime when new chat messages arrive.'
    },
    {
      key: 'quietHours',
      label: 'Quiet Hours (10 PM – 8 AM)',
      desc: 'Pause non-urgent alerts overnight while keeping order receipts active.'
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
            <h2 className="pref-header-title">Notification Preferences</h2>
            <p className="pref-header-sub">Choose which PetLink updates you receive and how we notify you.</p>
          </div>
        </div>

        <div className="pref-header-actions">
          <button type="button" className="pref-btn-secondary" onClick={handleReset}>
            <RotateCcw size={13} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
            Reset Defaults
          </button>
          <button type="button" className="pref-btn-primary" onClick={handleSave}>
            <Save size={14} />
            <span>Save Preferences</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="pref-status-banner success" role="status">
          <CheckCircle2 size={16} />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="pref-two-col-grid">
        {/* Left Card: Alert Categories */}
        <section className="pref-section-card">
          <div className="pref-section-head">
            <div className="pref-section-icon" style={{ backgroundColor: 'rgba(234, 179, 8, 0.12)', color: '#D97706' }}>
              <Bell size={18} />
            </div>
            <div>
              <h3 className="pref-section-title">Alert Categories</h3>
              <p className="pref-section-sub">Control notifications across PetLink modules</p>
            </div>
          </div>

          <div className="pref-toggle-list">
            {alertCategories.map((item) => (
              <div key={item.key} className="pref-toggle-row">
                <div className="pref-toggle-info">
                  <span className="pref-toggle-label">{item.label}</span>
                  <span className="pref-toggle-desc">{item.desc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(prefs[item.key])}
                  className={`pref-switch ${prefs[item.key] ? 'on' : ''}`}
                  onClick={() => togglePref(item.key)}
                >
                  <span className="pref-switch-thumb" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Right Card: Delivery Channels */}
        <section className="pref-section-card">
          <div className="pref-section-head">
            <div className="pref-section-icon" style={{ backgroundColor: 'rgba(0, 102, 204, 0.1)', color: '#0066CC' }}>
              <Mail size={18} />
            </div>
            <div>
              <h3 className="pref-section-title">Delivery Channels</h3>
              <p className="pref-section-sub">Decide where alerts are delivered</p>
            </div>
          </div>

          <div className="pref-toggle-list">
            {deliveryChannels.map((item) => (
              <div key={item.key} className="pref-toggle-row">
                <div className="pref-toggle-info">
                  <span className="pref-toggle-label">{item.label}</span>
                  <span className="pref-toggle-desc">{item.desc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(prefs[item.key])}
                  className={`pref-switch ${prefs[item.key] ? 'on' : ''}`}
                  onClick={() => togglePref(item.key)}
                >
                  <span className="pref-switch-thumb" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
