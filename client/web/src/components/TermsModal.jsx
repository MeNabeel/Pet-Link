import React, { useState } from 'react';
import { X, ShieldCheck, FileText, Lock } from 'lucide-react';
import './TermsModal.css';

export default function TermsModal({ isOpen, initialTab = 'terms', onClose, onAccept }) {
  const [tab, setTab] = useState(initialTab);

  if (!isOpen) return null;

  return (
    <div className="terms-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="terms-modal-title" onClick={onClose}>
      <div className="terms-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="terms-modal-header">
          <div className="terms-modal-title-wrap">
            <div className="terms-modal-icon">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3 id="terms-modal-title" className="terms-modal-title">PetLink Terms &amp; Privacy Policy</h3>
              <p className="terms-modal-sub">Mandatory user agreement for all PetLink members</p>
            </div>
          </div>
          <button type="button" className="terms-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="terms-tab-bar">
          <button
            type="button"
            className={`terms-tab-btn ${tab === 'terms' ? 'active' : ''}`}
            onClick={() => setTab('terms')}
          >
            <FileText size={14} />
            <span>Terms of Service</span>
          </button>
          <button
            type="button"
            className={`terms-tab-btn ${tab === 'privacy' ? 'active' : ''}`}
            onClick={() => setTab('privacy')}
          >
            <Lock size={14} />
            <span>Privacy &amp; Safety</span>
          </button>
        </div>

        <div className="terms-modal-body">
          {tab === 'terms' ? (
            <>
              <section className="terms-section">
                <h4>1. Accurate Account &amp; Pet Information</h4>
                <p>
                  You agree to provide truthful contact details, vaccination status, and medical notes for every pet profile, marketplace listing, or shelter boarding booking created under your account.
                </p>
              </section>
              <section className="terms-section">
                <h4>2. Shelter Boarding &amp; One-Pet Protection</h4>
                <p>
                  Pets booked into an active boarding stay are automatically locked to <strong>In Shelter</strong> status until check-out. Bookings may be cancelled before check-in; shelter providers must log honest daily meals, care notes, and pickup milestones.
                </p>
              </section>
              <section className="terms-section">
                <h4>3. Payments, Safepay &amp; Cash on Delivery</h4>
                <p>
                  Online store and boarding payments processed through Safepay Pakistan or Cash on Delivery are bound by verified order status updates. Fraudulent listings, mistreatment of animals, or abusive messages result in immediate account suspension.
                </p>
              </section>
              <section className="terms-section">
                <h4>4. Authentic Post-Stay Reviews</h4>
                <p>
                  Shelter reviews may only be submitted after a completed boarding stay and must reflect genuine care experiences.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="terms-section">
                <h4>1. Data We Collect</h4>
                <p>
                  PetLink stores your name, email address, phone number, city/address, pet health documents, order history, and shelter stay logs solely to operate platform services.
                </p>
              </section>
              <section className="terms-section">
                <h4>2. Password &amp; Account Security</h4>
                <p>
                  Passwords are encrypted using industry-standard bcrypt hashing and are never stored in plain text. Recovery OTP codes are SHA-256 hashed, expire after 10 minutes, and lock out after 5 invalid tries.
                </p>
              </section>
              <section className="terms-section">
                <h4>3. Media &amp; Location Usage</h4>
                <p>
                  Uploaded pet and care photos are served securely via Cloudinary. Live GPS coordinates are used strictly to discover nearby veterinary clinics and boarding shelters and are never sold to third parties.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="terms-modal-footer">
          <button type="button" className="terms-btn-secondary" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="terms-btn-primary"
            onClick={() => {
              if (onAccept) onAccept();
              onClose();
            }}
          >
            I Understand &amp; Accept
          </button>
        </div>
      </div>
    </div>
  );
}
