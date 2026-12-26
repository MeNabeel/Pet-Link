import API_URL from '@/config';
import React, { useState, useEffect, useMemo } from 'react';
import {
  PawPrint,
  MapPin,
  Utensils,
  Truck,
  Heart,
  Clock,
  Phone,
  MessageSquare,
  RefreshCw,
  Check,
  Sparkles,
  HeartPulse,
  Building2,
  Calendar,
  Navigation,
  ShieldCheck,
  Star,
  AlertTriangle,
  CreditCard,
  XCircle
} from 'lucide-react';
import { getAuthHeaders } from '../utils/authHeaders';
import { toast } from '../utils/toast';
import './ShelteredPetTracker.css';

const ACTIVE_STATUSES = ['Pending', 'Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In'];

const PICKUP_STAGES = [
  { key: 'Requested', label: 'Scheduled' },
  { key: 'Driver Dispatched', label: 'Dispatched' },
  { key: 'On the Road', label: 'On the Road' },
  { key: 'Picked Up', label: 'Picked Up' },
  { key: 'Arrived at Shelter', label: 'Arrived' }
];

const formatDateShort = (iso) => {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
};

const formatRelative = (iso) => {
  if (!iso) return 'Not yet updated';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Recently';
  const diffMins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs} hr ago`;
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) + ' • ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const getPickupStageIndex = (pickupStatus, bookingStatus) => {
  const s = (pickupStatus || '').toLowerCase();
  if (s.includes('returned') || s.includes('drop-off') || s.includes('arrived')) return 4;
  if (s.includes('picked up')) return 3;
  if (s.includes('road') || s.includes('transit') || s.includes('way') || s.includes('en route')) return 2;
  if (s.includes('dispatch') || s.includes('assigned')) return 1;
  if ((bookingStatus || '').toLowerCase() === 'active') return 4;
  return 0;
};

const getLogCategoryMeta = (category) => {
  const c = (category || '').toLowerCase();
  if (c.includes('meal') || c.includes('food')) return { cls: 'meal', Icon: Utensils };
  if (c.includes('pickup') || c.includes('road') || c.includes('transit')) return { cls: 'pickup', Icon: Truck };
  if (c.includes('walk') || c.includes('play')) return { cls: 'walk', Icon: PawPrint };
  if (c.includes('med') || c.includes('health')) return { cls: 'med', Icon: HeartPulse };
  if (c.includes('groom') || c.includes('bath')) return { cls: 'groom', Icon: Sparkles };
  return { cls: 'general', Icon: Building2 };
};

export default function ShelteredPetTracker({ user, onBrowseShelters, onOpenChat, onBookingsCountChange, onReviewSubmitted }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterMode, setFilterMode] = useState('all'); // 'active' | 'all'
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const [logCategoryFilter, setLogCategoryFilter] = useState('All');

  // Post-stay Shelter Review states
  const [reviewRating, setReviewRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');

  // Cancel & Safepay Payment states
  const [cancelConfirmBooking, setCancelConfirmBooking] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [payingBookingId, setPayingBookingId] = useState(null);

  const userId = user?._id || user?.id;

  const fetchBookings = async (silent = false) => {
    if (!userId) {
      setLoading(false);
      return;
    }
    try {
      if (silent) setRefreshing(true);
      else setLoading(true);

      const res = await fetch(`${API_URL}/api/shelter/user/bookings`, {
        headers: getAuthHeaders(user)
      });

      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setBookings(list);

        const activeCount = list.filter(b => ACTIVE_STATUSES.includes(b.status)).length;
        if (onBookingsCountChange) onBookingsCountChange(activeCount);

        setSelectedBookingId(prev => {
          if (prev && list.some(b => String(b.id) === String(prev))) return prev;
          const pendingReviewStay = list.find(b => (b.status || '').toLowerCase() === 'completed' && !b.hasReviewed);
          const firstActive = list.find(b => ACTIVE_STATUSES.includes(b.status));
          return firstActive ? firstActive.id : (pendingReviewStay ? pendingReviewStay.id : (list[0]?.id || null));
        });
      }
    } catch (err) {
      console.error('Error loading user shelter bookings:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchBookings();
    const onUpdated = () => fetchBookings(true);
    window.addEventListener('petlink_pets_updated', onUpdated);

    // Live auto-refresh every 15s while tab is visible so meal & pickup road updates appear automatically
    const pollInterval = setInterval(() => {
      if (!document.hidden) {
        fetchBookings(true);
      }
    }, 15000);

    return () => {
      window.removeEventListener('petlink_pets_updated', onUpdated);
      clearInterval(pollInterval);
    };
  }, [userId]);

  const visibleBookings = useMemo(() => {
    if (filterMode === 'active') {
      return bookings.filter(b => ACTIVE_STATUSES.includes(b.status));
    }
    return bookings;
  }, [bookings, filterMode]);

  useEffect(() => {
    if (visibleBookings.length === 0) {
      setSelectedBookingId(null);
      return;
    }
    if (!visibleBookings.some(b => String(b.id) === String(selectedBookingId))) {
      setSelectedBookingId(visibleBookings[0].id);
    }
  }, [visibleBookings, selectedBookingId]);

  const selectedBooking = useMemo(
    () => visibleBookings.find(b => String(b.id) === String(selectedBookingId)) || visibleBookings[0] || null,
    [visibleBookings, selectedBookingId]
  );

  // Reset review form when switching selected booking
  useEffect(() => {
    setReviewRating(5);
    setHoverRating(0);
    setReviewComment('');
    setReviewError('');
    setReviewSuccess('');
  }, [selectedBooking?.id]);

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!selectedBooking) return;
    setReviewError('');
    setReviewSuccess('');

    if (!reviewRating || reviewRating < 1 || reviewRating > 5) {
      setReviewError('Please select a star rating between 1 and 5.');
      return;
    }

    setReviewSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/shelter/reviews`, {
        method: 'POST',
        headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          bookingId: selectedBooking.id,
          rating: reviewRating,
          comment: reviewComment.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setReviewSuccess('Thank you! Your review has been published and the shelter rating has been updated.');
        toast.success('Shelter review published! Rating updated.');
        setReviewComment('');
        await fetchBookings(true);
        if (onReviewSubmitted) onReviewSubmitted();
      } else {
        setReviewError(data.message || 'Unable to submit review.');
      }
    } catch (err) {
      setReviewError('Network error submitting review: ' + err.message);
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleConfirmCancelBooking = async () => {
    if (!cancelConfirmBooking) return;
    setCancelling(true);
    try {
      const res = await fetch(`${API_URL}/api/shelter/user/bookings/${cancelConfirmBooking.id}/cancel`, {
        method: 'PUT',
        headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: 'Cancelled by pet owner' })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`${cancelConfirmBooking.petName || 'Your pet'}'s booking was cancelled and status restored to Active.`, 'Booking Cancelled');
        setCancelConfirmBooking(null);
        await fetchBookings(true);
        window.dispatchEvent(new CustomEvent('petlink_pets_updated'));
      } else {
        toast.error(data.message || 'Could not cancel booking.');
      }
    } catch (err) {
      toast.error('Error cancelling booking: ' + err.message);
    } finally {
      setCancelling(false);
    }
  };

  const handlePayWithSafepay = async (booking) => {
    if (!booking?.id) return;
    setPayingBookingId(booking.id);
    try {
      const res = await fetch(`${API_URL}/api/shelter/user/bookings/${booking.id}/pay-safepay`, {
        method: 'POST',
        headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          returnUrl: `${window.location.origin}${window.location.pathname}`
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.checkoutUrl) {
        toast.info('Redirecting to Safepay Pakistan checkout...', 'Safepay');
        window.location.href = data.checkoutUrl;
      } else {
        toast.error(data.message || 'Unable to launch Safepay checkout.');
      }
    } catch (err) {
      toast.error('Payment error: ' + err.message);
    } finally {
      setPayingBookingId(null);
    }
  };

  const filteredCareLogs = useMemo(() => {
    const logs = Array.isArray(selectedBooking?.careLogs) ? selectedBooking.careLogs : [];
    if (logCategoryFilter === 'All') return logs;
    return logs.filter(l => (l.category || '').toLowerCase().includes(logCategoryFilter.toLowerCase()));
  }, [selectedBooking, logCategoryFilter]);

  if (loading) {
    return (
      <div className="market-loading-box" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '56px' }}>
        <div className="spinner-loader" style={{ borderColor: 'var(--color-primary)' }} />
        <p style={{ marginTop: '14px', color: '#64748B', fontWeight: 600 }}>Loading your sheltered pets & live care updates...</p>
      </div>
    );
  }

  if (bookings.length === 0) {
    return (
      <div className="petlink-empty-state">
        <div className="petlink-empty-icon-badge">
          <PawPrint size={26} />
        </div>
        <h4>No sheltered pets yet</h4>
        <p>When you book a shelter for your pet, you can track where your pet is, what they eat, and live pickup road updates right here.</p>
        {onBrowseShelters && (
          <button type="button" className="empty-reset-btn" onClick={onBrowseShelters}>
            <Building2 size={14} />
            <span>Explore Shelters</span>
          </button>
        )}
      </div>
    );
  }

  const activeCount = bookings.filter(b => ACTIVE_STATUSES.includes(b.status)).length;
  const stageIdx = selectedBooking ? getPickupStageIndex(selectedBooking.pickupStatus, selectedBooking.status) : 0;
  const hasPickupService = selectedBooking && (
    (selectedBooking.pickupOption && selectedBooking.pickupOption !== 'No Pickup') ||
    selectedBooking.pickupDriverName ||
    selectedBooking.pickupLocationNote
  );

  return (
    <div className="spt-shell">
      {/* LEFT PANEL: SHELTERED PETS LIST */}
      <div className="spt-list-panel">
        <div className="spt-list-header">
          <div className="spt-list-top-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <h4 className="spt-list-title">My Shelter Stays ({bookings.length})</h4>
              <span className="spt-live-badge" title="Auto-updates every 15 seconds">
                <span className="spt-live-dot" />
                Live
              </span>
            </div>
            <button
              type="button"
              className="spt-icon-refresh-btn"
              onClick={() => fetchBookings(true)}
              disabled={refreshing}
            >
              <RefreshCw size={12} className={refreshing ? 'spin' : ''} />
              <span>{refreshing ? 'Updating' : 'Refresh'}</span>
            </button>
          </div>

          <div className="spt-filter-tabs">
            <button
              type="button"
              className={`spt-filter-tab ${filterMode === 'active' ? 'active' : ''}`}
              onClick={() => setFilterMode('active')}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              className={`spt-filter-tab ${filterMode === 'all' ? 'active' : ''}`}
              onClick={() => setFilterMode('all')}
            >
              All Stays ({bookings.length})
            </button>
          </div>
        </div>

        <div className="spt-list-scroll">
          {visibleBookings.length === 0 ? (
            <div className="spt-empty-logs" style={{ marginTop: '6px' }}>
              <PawPrint size={22} color="#94A3B8" />
              <h5>No active stays right now</h5>
              <p>Switch to "All Stays" to inspect completed stays.</p>
            </div>
          ) : (
            visibleBookings.map((b) => {
              const isSelected = selectedBooking && String(selectedBooking.id) === String(b.id);
              const statusSlug = (b.status || 'Pending').toLowerCase().replace(/\s+/g, '-');
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`spt-stay-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    setSelectedBookingId(b.id);
                    setLogCategoryFilter('All');
                  }}
                >
                  <div className="spt-stay-top">
                    <img
                      src={b.petImage || 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=150'}
                      alt={b.petName || 'Pet'}
                      className="spt-stay-avatar"
                    />
                    <div className="spt-stay-meta">
                      <div className="spt-stay-pet-name">{b.petName || 'Companion'}</div>
                      <div className="spt-stay-shelter-name">{b.shelterName || 'Shelter'}</div>
                    </div>
                  </div>
                  <div className="spt-stay-bottom">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                      <span className={`spt-status-pill ${statusSlug}`}>{b.status || 'Pending'}</span>
                      {(b.status || '').toLowerCase() === 'completed' && !b.hasReviewed && (
                        <span className="spt-review-needed-pill">
                          <Star size={10} fill="#F59E0B" color="#F59E0B" />
                          <span>Rate Stay</span>
                        </span>
                      )}
                    </div>
                    <span className="spt-stay-dates">
                      {formatDateShort(b.checkInDate)} → {formatDateShort(b.checkOutDate)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT PANEL: LIVE DETAILS, PICKUP TRACKING & CARE TIMELINE */}
      <div className="spt-detail-panel">
        {!selectedBooking ? (
          <div className="spt-detail-scroll" style={{ justifyContent: 'center', alignItems: 'center' }}>
            <div className="spt-empty-logs">
              <PawPrint size={26} color="#94A3B8" />
              <h5>Select a shelter stay</h5>
              <p>Choose a pet stay from the left panel to view live meals, shelter location, and pickup updates.</p>
            </div>
          </div>
        ) : (
          <div className="spt-detail-scroll">
            {/* HERO BANNER */}
            <div className="spt-hero-card">
              <div className="spt-hero-left">
                <img
                  src={selectedBooking.petImage || 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=150'}
                  alt={selectedBooking.petName || 'Pet'}
                  className="spt-hero-avatar"
                />
                <div style={{ minWidth: 0 }}>
                  <div className="spt-hero-title-row">
                    <h3 className="spt-hero-name">{selectedBooking.petName || 'Your Pet'}</h3>
                    <span className={`spt-status-pill ${(selectedBooking.status || 'Pending').toLowerCase().replace(/\s+/g, '-')}`}>
                      {selectedBooking.status === 'Active' ? 'Staying in Shelter' : (selectedBooking.status || 'Pending')}
                    </span>
                    <span className={`spt-payment-pill ${(selectedBooking.paymentStatus || '').toLowerCase() === 'paid' ? 'paid' : 'unpaid'}`}>
                      {(selectedBooking.paymentStatus || '').toLowerCase() === 'paid'
                        ? `Paid • ${selectedBooking.paymentMethod || 'Safepay'}`
                        : `Unpaid • ${selectedBooking.paymentMethod || 'Cash at Shelter'}`}
                    </span>
                  </div>
                  <div className="spt-hero-sub">
                    <span><Building2 size={12} style={{ verticalAlign: '-2px', marginRight: '4px' }} />{selectedBooking.shelterName || 'Shelter'}</span>
                    <span><MapPin size={12} style={{ verticalAlign: '-2px', marginRight: '3px' }} />{selectedBooking.shelterAddress || selectedBooking.shelterCity || 'Pakistan'}</span>
                    <span><Calendar size={12} style={{ verticalAlign: '-2px', marginRight: '3px' }} />{formatDateShort(selectedBooking.checkInDate)} – {formatDateShort(selectedBooking.checkOutDate)} ({selectedBooking.duration || 1} nights)</span>
                  </div>
                </div>
              </div>

              <div className="spt-hero-actions">
                {(selectedBooking.paymentStatus || '').toLowerCase() !== 'paid' &&
                  !['Cancelled', 'Rejected'].includes(selectedBooking.status) && (
                    <button
                      type="button"
                      className="spt-pay-btn"
                      onClick={() => handlePayWithSafepay(selectedBooking)}
                      disabled={payingBookingId === selectedBooking.id}
                    >
                      <CreditCard size={13} />
                      <span>{payingBookingId === selectedBooking.id ? 'Opening Safepay...' : 'Pay with Safepay'}</span>
                    </button>
                  )}

                {['Pending', 'Accepted', 'Approved', 'Confirmed'].includes(selectedBooking.status) && (
                  <button
                    type="button"
                    className="spt-cancel-btn"
                    onClick={() => setCancelConfirmBooking(selectedBooking)}
                  >
                    <XCircle size={13} />
                    <span>Cancel Booking</span>
                  </button>
                )}

                {selectedBooking.shelterPhone && (
                  <a href={`tel:${selectedBooking.shelterPhone}`} className="spt-call-btn">
                    <Phone size={13} />
                    <span>{selectedBooking.shelterPhone}</span>
                  </a>
                )}
                {onOpenChat && (
                  <button
                    type="button"
                    className="spt-chat-btn"
                    onClick={() => onOpenChat({
                      pet: null,
                      owner: {
                        _id: selectedBooking.shelterOwnerId || selectedBooking.shelterId,
                        name: selectedBooking.shelterName || 'Shelter',
                        role: 'shelter_provider',
                        phone: selectedBooking.shelterPhone || ''
                      }
                    })}
                  >
                    <MessageSquare size={14} />
                    <span>Chat with Shelter</span>
                  </button>
                )}
              </div>
            </div>

            {/* POST-STAY SHELTER REVIEW SECTION (FOR COMPLETED STAYS) */}
            {(selectedBooking.status || '').toLowerCase() === 'completed' && (
              <div className="spt-review-card">
                {selectedBooking.hasReviewed && selectedBooking.userReview ? (
                  <div>
                    <div className="spt-section-header" style={{ marginBottom: '8px' }}>
                      <h4 className="spt-section-title">
                        <Star size={15} fill="#F59E0B" color="#F59E0B" />
                        <span>Your Verified Shelter Review</span>
                      </h4>
                      <div className="spt-static-stars">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            size={14}
                            fill={n <= selectedBooking.userReview.rating ? '#F59E0B' : 'none'}
                            color={n <= selectedBooking.userReview.rating ? '#F59E0B' : '#CBD5E1'}
                          />
                        ))}
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', marginLeft: '4px' }}>
                          {selectedBooking.userReview.rating}.0 / 5
                        </span>
                      </div>
                    </div>
                    {selectedBooking.userReview.comment && (
                      <p className="spt-log-details" style={{ marginTop: 0 }}>
                        "{selectedBooking.userReview.comment}"
                      </p>
                    )}
                    {selectedBooking.userReview.response && (
                      <div className="spt-shelter-reply-box">
                        <strong>Shelter Reply:</strong> {selectedBooking.userReview.response}
                      </div>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSubmitReview}>
                    <div className="spt-section-header" style={{ marginBottom: '6px' }}>
                      <h4 className="spt-section-title">
                        <Star size={15} fill="#F59E0B" color="#F59E0B" />
                        <span>Stay Completed — Rate & Review {selectedBooking.shelterName || 'This Shelter'}</span>
                      </h4>
                      <span className="spt-review-needed-pill">Action Required</span>
                    </div>
                    <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#475569' }}>
                      How was {selectedBooking.petName || 'your pet'}'s care, meals, and boarding experience? Your rating updates this shelter's live score.
                    </p>

                    {reviewError && (
                      <div className="spt-review-alert error">
                        <AlertTriangle size={14} />
                        <span>{reviewError}</span>
                      </div>
                    )}
                    {reviewSuccess && (
                      <div className="spt-review-alert success">
                        <Check size={14} />
                        <span>{reviewSuccess}</span>
                      </div>
                    )}

                    <div className="spt-star-picker-row">
                      <span className="spt-star-picker-label">Your Rating:</span>
                      <div className="spt-star-buttons" role="radiogroup" aria-label="Shelter star rating">
                        {[1, 2, 3, 4, 5].map((starVal) => {
                          const active = starVal <= (hoverRating || reviewRating);
                          return (
                            <button
                              key={starVal}
                              type="button"
                              className={`spt-star-btn ${active ? 'active' : ''}`}
                              onMouseEnter={() => setHoverRating(starVal)}
                              onMouseLeave={() => setHoverRating(0)}
                              onClick={() => setReviewRating(starVal)}
                              aria-label={`${starVal} star${starVal > 1 ? 's' : ''}`}
                            >
                              <Star size={20} fill={active ? '#F59E0B' : 'none'} color={active ? '#F59E0B' : '#94A3B8'} />
                            </button>
                          );
                        })}
                      </div>
                      <span className="spt-star-score-text">{hoverRating || reviewRating} / 5</span>
                    </div>

                    <textarea
                      className="spt-review-textarea"
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder={`Share feedback on ${selectedBooking.shelterName || 'the shelter'}'s care, cleanliness, meals, and pickup service...`}
                      rows={3}
                    />

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
                      <button type="submit" className="spt-chat-btn" disabled={reviewSubmitting}>
                        <Star size={14} />
                        <span>{reviewSubmitting ? 'Submitting Review...' : 'Submit Review'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* 3 LIVE SNAPSHOT CARDS */}
            <div className="spt-snapshot-grid">
              <div className="spt-snap-card">
                <div className="spt-snap-label">
                  <MapPin size={13} color="#0066CC" />
                  <span>Where Pet Is Now</span>
                </div>
                <div className="spt-snap-value">
                  {selectedBooking.currentLocation ||
                    (selectedBooking.pickupLocationNote
                      ? `In Transit • ${selectedBooking.pickupLocationNote}`
                      : selectedBooking.status === 'Active'
                        ? `${selectedBooking.shelterName || 'Shelter'} Boarding Area`
                        : selectedBooking.status === 'Pending'
                          ? 'Awaiting Shelter Approval'
                          : `${selectedBooking.shelterName || 'Shelter'}`)}
                </div>
                <div className="spt-snap-sub">
                  {selectedBooking.shelterCity || 'Verified PetLink Shelter'}
                </div>
              </div>

              <div className="spt-snap-card">
                <div className="spt-snap-label">
                  <Utensils size={13} color="#EA580C" />
                  <span>Last Meal / Diet</span>
                </div>
                <div className="spt-snap-value">
                  {selectedBooking.lastMealNote || 'No meal logged yet'}
                </div>
                <div className="spt-snap-sub">
                  {selectedBooking.lastFedAt ? `Fed ${formatRelative(selectedBooking.lastFedAt)}` : 'Provider updates meals daily'}
                </div>
              </div>

              <div className="spt-snap-card">
                <div className="spt-snap-label">
                  <Heart size={13} color="#16A34A" />
                  <span>Mood & Boarding Plan</span>
                </div>
                <div className="spt-snap-value">
                  {selectedBooking.currentMood || (selectedBooking.status === 'Active' ? 'Settled & Supervised' : 'Scheduled Stay')}
                </div>
                <div className="spt-snap-sub">
                  {selectedBooking.serviceName || 'Standard Boarding'} • {Number(selectedBooking.totalAmount || 0).toLocaleString()} PKR
                </div>
              </div>
            </div>

            {/* LIVE PICKUP & ROAD TRACKING */}
            {hasPickupService && (
              <div className="spt-section-card">
                <div className="spt-section-header">
                  <h4 className="spt-section-title">
                    <Truck size={15} color="#0066CC" />
                    <span>Live Pickup & Road Tracking ({selectedBooking.pickupOption})</span>
                  </h4>
                  <span className="spt-status-pill accepted">
                    {selectedBooking.pickupStatus || 'Requested'}
                  </span>
                </div>

                <div className="spt-pickup-steps">
                  {PICKUP_STAGES.map((stage, idx) => {
                    const isDone = idx < stageIdx;
                    const isCurrent = idx === stageIdx;
                    return (
                      <div key={stage.key} className={`spt-pickup-step ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}`}>
                        <span className="spt-pickup-dot">
                          {isDone ? <Check size={12} /> : idx + 1}
                        </span>
                        <span>{stage.label}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="spt-road-info-box">
                  <div className="spt-road-item">
                    <span className="spt-road-label">Current Road / Checkpoint</span>
                    <span className="spt-road-val">
                      <Navigation size={12} color="#0066CC" style={{ verticalAlign: '-2px', marginRight: '4px' }} />
                      {selectedBooking.pickupLocationNote || 'Waiting for driver road update'}
                    </span>
                  </div>
                  <div className="spt-road-item">
                    <span className="spt-road-label">Estimated Arrival (ETA)</span>
                    <span className="spt-road-val">
                      <Clock size={12} color="#D97706" style={{ verticalAlign: '-2px', marginRight: '4px' }} />
                      {selectedBooking.pickupEta || 'Not set yet'}
                    </span>
                  </div>
                  <div className="spt-road-item">
                    <span className="spt-road-label">Driver & Vehicle</span>
                    <span className="spt-road-val">
                      {selectedBooking.pickupDriverName
                        ? `${selectedBooking.pickupDriverName}${selectedBooking.pickupDriverPhone ? ` (${selectedBooking.pickupDriverPhone})` : ''}${selectedBooking.pickupVehicle ? ` • ${selectedBooking.pickupVehicle}` : ''}`
                        : 'Driver will be assigned before dispatch'}
                    </span>
                  </div>
                  <div className="spt-road-item">
                    <span className="spt-road-label">Pickup Address & Last Update</span>
                    <span className="spt-road-val">
                      {selectedBooking.pickupAddress || 'Owner address'} {selectedBooking.pickupUpdatedAt ? `• ${formatRelative(selectedBooking.pickupUpdatedAt)}` : ''}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* DAILY CARE & MEAL UPDATES FEED */}
            <div className="spt-section-card">
              <div className="spt-section-header">
                <h4 className="spt-section-title">
                  <ShieldCheck size={15} color="#16A34A" />
                  <span>Daily Care, Meals & Road Updates ({(selectedBooking.careLogs || []).length})</span>
                </h4>
                <div className="spt-cat-chips">
                  {['All', 'Meal', 'Pickup', 'Walk', 'Medication', 'Grooming'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`spt-cat-chip ${logCategoryFilter === cat ? 'active' : ''}`}
                      onClick={() => setLogCategoryFilter(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCareLogs.length === 0 ? (
                <div className="spt-empty-logs">
                  <Utensils size={24} color="#94A3B8" />
                  <h5>No care updates posted yet</h5>
                  <p>
                    {logCategoryFilter === 'All'
                      ? `${selectedBooking.shelterName || 'The shelter'} hasn't posted meal, walk, or road updates yet. Click Refresh to check for new updates.`
                      : `No "${logCategoryFilter}" updates have been logged yet.`}
                  </p>
                </div>
              ) : (
                <div className="spt-timeline">
                  {filteredCareLogs.map((log) => {
                    const { cls, Icon } = getLogCategoryMeta(log.category);
                    return (
                      <div key={log.id} className="spt-log-item">
                        <div className={`spt-log-icon ${cls}`}>
                          <Icon size={16} />
                        </div>
                        <div className="spt-log-body">
                          <div className="spt-log-top">
                            <span className="spt-log-title">{log.title || log.category}</span>
                            <span className="spt-log-time">{formatRelative(log.createdAt)}</span>
                          </div>
                          <div className="spt-log-tags">
                            <span className="spt-log-tag">{log.category}</span>
                            {log.foodItem && (
                              <span className="spt-log-tag">
                                <Utensils size={11} color="#EA580C" />
                                <span>Fed: {log.foodItem}</span>
                              </span>
                            )}
                            {log.locationNote && (
                              <span className="spt-log-tag">
                                <MapPin size={11} color="#0066CC" />
                                <span>{log.locationNote}</span>
                              </span>
                            )}
                            {log.mood && (
                              <span className="spt-log-tag">
                                <Heart size={11} color="#16A34A" />
                                <span>{log.mood}</span>
                              </span>
                            )}
                          </div>
                          {log.details && <p className="spt-log-details">{log.details}</p>}
                          {log.photo && (
                            <img
                              src={log.photo}
                              alt={log.title || 'Care update'}
                              className="spt-log-photo"
                              onClick={() => window.open(log.photo, '_blank', 'noopener,noreferrer')}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* In-UI Cancel Booking Confirmation Modal */}
      {cancelConfirmBooking && (
        <div className="spt-confirm-overlay" onClick={() => !cancelling && setCancelConfirmBooking(null)}>
          <div className="spt-confirm-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="spt-confirm-icon">
              <AlertTriangle size={22} />
            </div>
            <h4>Cancel Shelter Booking?</h4>
            <p>
              Are you sure you want to cancel <strong>{cancelConfirmBooking.petName || 'your pet'}</strong>'s stay at{' '}
              <strong>{cancelConfirmBooking.shelterName || 'this shelter'}</strong>? Your pet's status will immediately return to <strong>Active</strong>.
            </p>
            <div className="spt-confirm-actions">
              <button
                type="button"
                className="spt-call-btn"
                onClick={() => setCancelConfirmBooking(null)}
                disabled={cancelling}
              >
                Keep Booking
              </button>
              <button
                type="button"
                className="spt-cancel-confirm-btn"
                onClick={handleConfirmCancelBooking}
                disabled={cancelling}
              >
                {cancelling ? 'Cancelling...' : 'Yes, Cancel Stay'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
