import API_URL from '@/config';
import React, { useRef, useState, useEffect, useCallback } from 'react';
import { 
  Settings, ShoppingBag, LogOut, ChevronRight, Mail, Phone, Camera, MapPin, 
  Calendar, BadgeCheck, PawPrint, Heart, Bookmark, Bell, Shield,
  ShieldCheck, HeartHandshake, Sliders, LifeBuoy, X, Eye, Trash2,
  Package, Truck, CheckCircle2, Clock, Search, AlertTriangle, Copy, Check
} from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import PetImage from '../components/PetImage';
import { uploadFileToCloudinary } from '../utils/uploadMedia';
import UserAvatar from '../components/UserAvatar';
import './Profile.css';

export default function Profile({ 
  user, 
  onNavigateToSettings, 
  onLogout, 
  onUpdateUser, 
  onNavigateToAddresses,
  onNavigateToNotifications,
  onNavigateToPrivacy,
  onViewPetDetails
}) {
  const profileInputRef = useRef(null);

  // Favorites, Saved, Registered Pets & Orders Data State
  const [favoritesList, setFavoritesList] = useState([]);
  const [savedList, setSavedList] = useState([]);
  const [savedProductsList, setSavedProductsList] = useState([]);
  const [registeredPetsList, setRegisteredPetsList] = useState([]);
  const [ordersList, setOrdersList] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  // Active Overlay Modal ('none' | 'favorites' | 'saved' | 'pets' | 'orders')
  const [activeModal, setActiveModal] = useState('none');
  const [quickViewPet, setQuickViewPet] = useState(null);

  // Order Tracking & Expandable Order Detail State
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [trackOrderInput, setTrackOrderInput] = useState('');
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  // Delete Profile Confirmation Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmedCheck, setDeleteConfirmedCheck] = useState(false);
  const [deletingProfile, setDeletingProfile] = useState(false);
  const [deleteProfileError, setDeleteProfileError] = useState('');

  const userId = user && (user._id || user.id);
  const userEmail = user?.email || '';

  // Fetch User Favorites, Saved Items & Registered Pets
  const loadUserData = useCallback(async () => {
    if (!userId) return;
    setLoadingItems(true);
    try {
      // 1. Fetch Wishlist / Favorites
      try {
        const favRes = await fetch(`${API_URL}/api/wishlist/owner/${userId}`);
        if (favRes.ok) {
          const favData = await favRes.json();
          setFavoritesList(Array.isArray(favData.wishlist) ? favData.wishlist : []);
        } else {
          setFavoritesList([]);
        }
      } catch (e) {
        console.error('Error fetching favorites:', e);
        setFavoritesList([]);
      }

      // 1B. Fetch Synced Store Product Favorites (Web + Mobile)
      try {
        const prodWishRes = await fetch(`${API_URL}/api/wishlist/products/owner/${encodeURIComponent(userId)}`);
        if (prodWishRes.ok) {
          const prodWishData = await prodWishRes.json();
          setSavedProductsList(Array.isArray(prodWishData.products) ? prodWishData.products : []);
        } else {
          setSavedProductsList([]);
        }
      } catch (e) {
        console.error('Error fetching saved store products:', e);
        setSavedProductsList([]);
      }

      // 2. Load Saved Pet IDs from localStorage
      const savedStored = localStorage.getItem(`petlink_saved_pets_${userId}`);
      let savedIds = [];
      try {
        savedIds = savedStored ? JSON.parse(savedStored) : [];
        if (!Array.isArray(savedIds)) savedIds = [];
      } catch (e) {
        console.error('Error parsing saved pets:', e);
      }

      if (savedIds.length > 0) {
        try {
          const fetchedSaved = await Promise.all(
            savedIds.map(async (id) => {
              try {
                const r = await fetch(`${API_URL}/api/pets/${id}`);
                if (r.ok) return await r.json();
              } catch (err) {
                console.error(`Error fetching individual pet ${id}:`, err);
              }
              return null;
            })
          );
          setSavedList(fetchedSaved.filter(Boolean));
        } catch (err) {
          console.error('Error populating saved pets:', err);
          setSavedList([]);
        }
      } else {
        setSavedList([]);
      }

      // 3. Fetch Registered Pets
      try {
        const petsRes = await fetch(`${API_URL}/api/pets/owner/${userId}`);
        if (petsRes.ok) {
          const petsData = await petsRes.json();
          setRegisteredPetsList(Array.isArray(petsData) ? petsData : []);
        } else {
          setRegisteredPetsList([]);
        }
      } catch (err) {
        console.error('Error fetching user registered pets:', err);
        setRegisteredPetsList([]);
      }

      // 4. Fetch User Orders Dynamically (Safepay + COD)
      try {
        const headers = { 'x-requester-id': userId };
        const token = localStorage.getItem('token') || localStorage.getItem('authToken');
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const ordersRes = await fetch(
          `${API_URL}/api/checkout/orders/user${userEmail ? `?email=${encodeURIComponent(userEmail)}` : ''}`,
          { headers }
        );
        if (ordersRes.ok) {
          const ordersData = await ordersRes.json();
          setOrdersList(Array.isArray(ordersData.orders) ? ordersData.orders : []);
        } else {
          setOrdersList([]);
        }
      } catch (err) {
        console.error('Error fetching user orders:', err);
        setOrdersList([]);
      }
    } catch (err) {
      console.error('Error fetching user profile stats data:', err);
    } finally {
      setLoadingItems(false);
      setInitialLoading(false);
    }
  }, [userId, userEmail]);

  useEffect(() => {
    loadUserData();

    const handleSync = () => {
      loadUserData();
    };
    const handleVisibility = () => {
      if (!document.hidden) loadUserData();
    };

    window.addEventListener('storage', handleSync);
    window.addEventListener('focus', handleSync);
    window.addEventListener('petlink_saved_pets_updated', handleSync);
    window.addEventListener('petlink_wishlist_updated', handleSync);
    window.addEventListener('petlink_orders_updated', handleSync);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('focus', handleSync);
      window.removeEventListener('petlink_saved_pets_updated', handleSync);
      window.removeEventListener('petlink_wishlist_updated', handleSync);
      window.removeEventListener('petlink_orders_updated', handleSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadUserData]);

  // If navigated from checkout "Track My Order", auto-open Orders modal & track that Order ID
  useEffect(() => {
    try {
      const pendingTrack = sessionStorage.getItem('petlink_track_order_id');
      if (pendingTrack) {
        sessionStorage.removeItem('petlink_track_order_id');
        setActiveModal('orders');
        setTrackOrderInput(pendingTrack);
        handleTrackOrderLookup(pendingTrack);
      }
    } catch {}
  }, []);

  const handleTrackOrderLookup = async (overrideCode) => {
    const query = String(overrideCode !== undefined ? overrideCode : trackOrderInput).trim();
    if (!query) {
      setTrackingError('Please enter a generated Order ID (e.g. PL-COD-123456).');
      setTrackedOrder(null);
      return;
    }
    setTrackingLoading(true);
    setTrackingError('');
    try {
      const res = await fetch(`${API_URL}/api/checkout/status/${encodeURIComponent(query)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.order) {
        setTrackedOrder(null);
        setTrackingError(data.message || `No confirmed order found for "${query}".`);
      } else {
        setTrackedOrder(data.order);
        setExpandedOrderId(data.order.id);
      }
    } catch {
      setTrackedOrder(null);
      setTrackingError('Unable to look up order status right now. Please try again.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleConfirmDeleteProfile = async () => {
    if (!deleteConfirmedCheck || deletingProfile) return;
    setDeletingProfile(true);
    setDeleteProfileError('');
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = localStorage.getItem('token') || localStorage.getItem('authToken');
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (userId) headers['x-requester-id'] = String(userId);

      const res = await fetch(`${API_URL}/api/auth/delete-account`, {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ confirmDelete: true })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Unable to delete profile right now.');
      }

      setShowDeleteModal(false);
      if (onLogout) {
        onLogout();
      }
    } catch (err) {
      setDeleteProfileError(err.message || 'Could not delete your profile. Please try again.');
    } finally {
      setDeletingProfile(false);
    }
  };

  if (!user) return null;

  const handleProfilePicChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      try {
        const uploadedUrl = await uploadFileToCloudinary(file, 'petlink/profiles');
        if (uploadedUrl) {
          onUpdateUser({ ...user, profilePic: uploadedUrl });
        }
      } catch (err) {
        console.error('Error uploading profile picture:', err);
        alert('Failed to upload profile picture. Please try again.');
      }
    }
  };

  const handleMenuClick = (title) => {
    alert(`Navigating to ${title}... Available in upcoming Sprint release.`);
  };

  // Remove Favorite
  const handleRemoveFavorite = async (e, petId) => {
    e.stopPropagation();
    if (!userId) return;
    try {
      const res = await fetch(`${API_URL}/api/wishlist/remove`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, petId })
      });
      if (res.ok) {
        setFavoritesList(prev => prev.filter(p => (p._id || p.id) !== petId));
        window.dispatchEvent(new Event('petlink_wishlist_updated'));
      }
    } catch (err) {
      console.error('Error removing favorite:', err);
    }
  };

  // Remove Saved Store Product (synced across Web + Mobile)
  const handleRemoveSavedProduct = async (e, productId) => {
    e.stopPropagation();
    if (!userId || !productId) return;
    setSavedProductsList(prev => prev.filter(p => String(p._id || p.id) !== String(productId)));
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('authToken');
      const headers = { 'Content-Type': 'application/json', 'x-requester-id': String(userId) };
      if (token) headers.Authorization = `Bearer ${token}`;
      await fetch(`${API_URL}/api/wishlist/products/remove`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId: String(userId), productId: String(productId) })
      });
      window.dispatchEvent(new Event('petlink_wishlist_updated'));
    } catch (err) {
      console.error('Error removing saved product:', err);
    }
  };

  // Remove Saved Pet
  const handleRemoveSaved = (e, petId) => {
    e.stopPropagation();
    if (!userId) return;
    const updated = savedList.filter(p => (p._id || p.id) !== petId);
    setSavedList(updated);
    const updatedIds = updated.map(p => p._id || p.id);
    localStorage.setItem(`petlink_saved_pets_${userId}`, JSON.stringify(updatedIds));
    window.dispatchEvent(new Event('petlink_saved_pets_updated'));
  };

  // Remove Registered Pet
  const handleRemoveRegisteredPet = async (e, petId) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to remove this pet profile?')) return;
    try {
      const res = await fetch(`${API_URL}/api/pets/${petId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setRegisteredPetsList(prev => prev.filter(p => (p._id || p.id) !== petId));
      }
    } catch (err) {
      console.error('Error deleting registered pet:', err);
    }
  };

  const formattedDate = user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric'
  }) : 'May 2024';

  const getOrderStepIndex = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'delivered' || s === 'completed') return 3;
    if (s === 'shipped' || s === 'dispatched' || s === 'in_transit') return 2;
    if (s === 'paid' || s === 'confirmed_cod' || s === 'confirmed' || s === 'processing') return 1;
    return 0;
  };

  const getOrderStatusLabel = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'paid') return { text: 'Paid', bg: '#ECFDF5', color: '#059669' };
    if (s === 'confirmed_cod') return { text: 'Confirmed (COD)', bg: '#EFF6FF', color: '#0066CC' };
    if (s === 'shipped' || s === 'dispatched') return { text: 'Shipped', bg: '#F5F3FF', color: '#7C3AED' };
    if (s === 'delivered' || s === 'completed') return { text: 'Delivered', bg: '#DCFCE7', color: '#15803D' };
    if (s === 'cancelled') return { text: 'Cancelled', bg: '#FEF2F2', color: '#DC2626' };
    return { text: 'Pending Payment', bg: '#FFFBEB', color: '#B45309' };
  };

  if (initialLoading) {
    return (
      <div className="profile-container">
        <div className="profile-card-wrapper">
          {/* Header Skeleton */}
          <div className="profile-horizontal-header-card">
            <div className="profile-header-left">
              <Skeleton width="56px" height="56px" style={{ borderRadius: '50%', flexShrink: 0 }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                <Skeleton width="150px" height="18px" style={{ borderRadius: '6px' }} />
                <Skeleton width="110px" height="12px" style={{ borderRadius: '4px' }} />
              </div>
            </div>
            <div className="profile-header-middle" style={{ gap: '8px' }}>
              <Skeleton width="180px" height="12px" style={{ borderRadius: '4px' }} />
              <Skeleton width="140px" height="12px" style={{ borderRadius: '4px' }} />
              <Skeleton width="160px" height="12px" style={{ borderRadius: '4px' }} />
            </div>
            <Skeleton width="140px" height="48px" style={{ borderRadius: '12px' }} />
          </div>

          {/* Stats Skeleton */}
          <div className="profile-stats-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="profile-stat-card">
                <Skeleton width="32px" height="32px" style={{ borderRadius: '8px', flexShrink: 0 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', flex: 1 }}>
                  <Skeleton width="80px" height="10px" style={{ borderRadius: '4px' }} />
                  <Skeleton width="34px" height="16px" style={{ borderRadius: '4px' }} />
                </div>
              </div>
            ))}
          </div>

          {/* Two Main Cards Skeleton */}
          <div className="profile-two-cards-grid">
            <div className="profile-large-card" style={{ gap: '10px' }}>
              <Skeleton width="170px" height="16px" style={{ borderRadius: '5px' }} />
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 0' }}>
                  <Skeleton width="30px" height="30px" style={{ borderRadius: '8px', flexShrink: 0 }} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                    <Skeleton width="130px" height="13px" style={{ borderRadius: '4px' }} />
                    <Skeleton width="180px" height="10px" style={{ borderRadius: '4px' }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="profile-large-card" style={{ gap: '10px' }}>
              <Skeleton width="130px" height="16px" style={{ borderRadius: '5px' }} />
              <div className="profile-quick-actions-grid">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} width="100%" height="52px" style={{ borderRadius: '10px' }} />
                ))}
              </div>
              <Skeleton width="100%" height="40px" style={{ borderRadius: '10px', marginTop: 'auto' }} />
            </div>
          </div>

          {/* Trust Bar Skeleton */}
          <div className="profile-trust-card">
            <Skeleton width="200px" height="14px" style={{ borderRadius: '4px' }} />
            <div className="profile-trust-grid">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} width="100%" height="44px" style={{ borderRadius: '10px' }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-container">
      <div className="profile-card-wrapper fade-in">
        
        {/* COMPACT SINGLE HORIZONTAL PROFILE CARD / HEADER */}
        <div className="profile-horizontal-header-card">
          
          {/* Left Section: Avatar, Name, Verified Badge, Username, Bio */}
          <div className="profile-header-left">
            <div className="profile-avatar-container">
              <UserAvatar
                src={user.profilePic}
                name={user.name}
                alt={user.name}
                className="profile-avatar-img"
                fontSize="26px"
              />
              <button 
                type="button" 
                className="profile-avatar-camera-btn" 
                onClick={() => profileInputRef.current.click()}
                title="Upload Profile Picture"
                aria-label="Upload Profile Picture"
              >
                <Camera size={13} />
              </button>
              <input 
                type="file" 
                ref={profileInputRef} 
                style={{ display: 'none' }} 
                accept="image/*"
                onChange={handleProfilePicChange}
              />
            </div>

            <div className="profile-user-info">
              <div className="profile-name-badge-row">
                <h2 className="profile-user-name">{user.name}</h2>
                <BadgeCheck size={18} className="profile-verified-badge" fill="#0066CC" color="#FFFFFF" />
              </div>
              <span className="profile-username-tag">@{user.username || user.email.split('@')[0]}</span>
              <p className="profile-user-bio">
                {user.bio || 'Pet lover and advocate. Building a better world for our furry friends.'}
              </p>
            </div>
          </div>

          {/* Vertical Divider 1 */}
          <div className="profile-v-divider" />

          {/* Middle Section: Email, Phone, Address */}
          <div className="profile-header-middle">
            <div className="profile-contact-item">
              <Mail size={15} className="profile-contact-icon" />
              <span>{user.email}</span>
            </div>
            
            <div className="profile-contact-item">
              <Phone size={15} className="profile-contact-icon" />
              <span>{user.phone || '0345 9422999'}</span>
            </div>

            <div className="profile-contact-item">
              <MapPin size={15} className="profile-contact-icon" />
              <span>{user.address || `${user.city || 'Lahore'}, ${user.province || 'Punjab'}`}</span>
            </div>
          </div>

          {/* Vertical Divider 2 */}
          <div className="profile-v-divider" />

          {/* Right Section: Member Since Soft Card */}
          <div className="profile-header-right">
            <div className="profile-member-since-card">
              <div className="profile-member-icon-box">
                <Calendar size={18} />
              </div>
              <div className="profile-member-info">
                <span className="profile-member-label">Member Since</span>
                <span className="profile-member-date">{formattedDate}</span>
                <span className="profile-member-status">Active Member</span>
              </div>
            </div>
          </div>

        </div>

        {/* TOP 4 STATS ROW */}
        <div className="profile-stats-grid">
          <div className="profile-stat-card clickable" onClick={() => setActiveModal('pets')}>
            <div className="profile-stat-icon-box" style={{ backgroundColor: 'rgba(0, 102, 204, 0.08)', color: 'var(--color-primary)' }}>
              <PawPrint size={18} />
            </div>
            <div className="profile-stat-info">
              <span className="profile-stat-label">REGISTERED PETS</span>
              <span className="profile-stat-value">{registeredPetsList.length}</span>
            </div>
          </div>

          {/* DYNAMIC ORDERS TRACKED STAT CARD */}
          <div className="profile-stat-card clickable" onClick={() => setActiveModal('orders')}>
            <div className="profile-stat-icon-box" style={{ backgroundColor: 'rgba(22, 163, 74, 0.08)', color: '#16A34A' }}>
              <ShoppingBag size={18} />
            </div>
            <div className="profile-stat-info">
              <span className="profile-stat-label">ORDERS TRACKED</span>
              <span className="profile-stat-value">{ordersList.length}</span>
            </div>
          </div>

          {/* DYNAMIC FAVORITES STAT CARD */}
          <div className="profile-stat-card clickable" onClick={() => setActiveModal('favorites')}>
            <div className="profile-stat-icon-box" style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)', color: '#EF4444' }}>
              <Heart size={18} />
            </div>
            <div className="profile-stat-info">
              <span className="profile-stat-label">FAVORITES</span>
              <span className="profile-stat-value">{favoritesList.length}</span>
            </div>
          </div>

          {/* DYNAMIC SAVED ITEMS STAT CARD */}
          <div className="profile-stat-card clickable" onClick={() => setActiveModal('saved')}>
            <div className="profile-stat-icon-box" style={{ backgroundColor: 'rgba(139, 92, 246, 0.08)', color: '#8B5CF6' }}>
              <Bookmark size={18} />
            </div>
            <div className="profile-stat-info">
              <span className="profile-stat-label">SAVED ITEMS</span>
              <span className="profile-stat-value">{savedList.length + savedProductsList.length}</span>
            </div>
          </div>
        </div>

        {/* TWO-COLUMN LARGE CARDS LAYOUT */}
        <div className="profile-two-cards-grid">
          
          {/* LEFT CARD — ACCOUNT & PREFERENCES */}
          <div className="profile-large-card">
            <div className="profile-card-header">
              <h3 className="profile-card-title">Account & Preferences</h3>
              <span className="profile-card-sub">Manage your account settings and preferences</span>
            </div>

            <div className="profile-pref-list">
              <div className="profile-pref-item" onClick={onNavigateToSettings}>
                <div className="profile-pref-left">
                  <div className="profile-pref-icon-box" style={{ backgroundColor: 'rgba(0, 102, 204, 0.08)', color: 'var(--color-primary)' }}>
                    <Settings size={18} />
                  </div>
                  <div className="profile-pref-text-group">
                    <span className="profile-pref-title">Account Settings</span>
                    <span className="profile-pref-desc">Update your personal information</span>
                  </div>
                </div>
                <ChevronRight size={16} color="var(--color-muted)" />
              </div>

              <div className="profile-pref-item" onClick={onNavigateToAddresses || (() => handleMenuClick('Addresses'))}>
                <div className="profile-pref-left">
                  <div className="profile-pref-icon-box" style={{ backgroundColor: 'rgba(22, 163, 74, 0.08)', color: '#16A34A' }}>
                    <MapPin size={18} />
                  </div>
                  <div className="profile-pref-text-group">
                    <span className="profile-pref-title">Addresses</span>
                    <span className="profile-pref-desc">Manage your saved addresses</span>
                  </div>
                </div>
                <ChevronRight size={16} color="var(--color-muted)" />
              </div>

              <div className="profile-pref-item" onClick={onNavigateToNotifications || (() => handleMenuClick('Notification Preferences'))}>
                <div className="profile-pref-left">
                  <div className="profile-pref-icon-box" style={{ backgroundColor: 'rgba(234, 179, 8, 0.08)', color: '#EAB308' }}>
                    <Bell size={18} />
                  </div>
                  <div className="profile-pref-text-group">
                    <span className="profile-pref-title">Notification Preferences</span>
                    <span className="profile-pref-desc">Choose how you want to be notified</span>
                  </div>
                </div>
                <ChevronRight size={16} color="var(--color-muted)" />
              </div>

              <div className="profile-pref-item" onClick={onNavigateToPrivacy || (() => handleMenuClick('Privacy & Security'))}>
                <div className="profile-pref-left">
                  <div className="profile-pref-icon-box" style={{ backgroundColor: 'rgba(139, 92, 246, 0.08)', color: '#8B5CF6' }}>
                    <Shield size={18} />
                  </div>
                  <div className="profile-pref-text-group">
                    <span className="profile-pref-title">Privacy & Security</span>
                    <span className="profile-pref-desc">Manage your privacy and security settings</span>
                  </div>
                </div>
                <ChevronRight size={16} color="var(--color-muted)" />
              </div>
            </div>
          </div>

          {/* RIGHT CARD — QUICK ACTIONS */}
          <div className="profile-large-card">
            <div className="profile-card-header">
              <h3 className="profile-card-title">Quick Actions</h3>
              <span className="profile-card-sub">Frequently used actions</span>
            </div>

            <div className="profile-quick-actions-grid">
              <div className="profile-quick-action-card" onClick={() => setActiveModal('orders')}>
                <div className="profile-quick-icon-box" style={{ backgroundColor: 'rgba(22, 163, 74, 0.08)', color: '#16A34A' }}>
                  <ShoppingBag size={17} />
                </div>
                <div className="profile-quick-text-group">
                  <span className="profile-quick-title">My Orders</span>
                  <span className="profile-quick-desc">Track orders ({ordersList.length})</span>
                </div>
              </div>

              <div className="profile-quick-action-card" onClick={() => setActiveModal('pets')}>
                <div className="profile-quick-icon-box" style={{ backgroundColor: 'rgba(0, 102, 204, 0.08)', color: 'var(--color-primary)' }}>
                  <PawPrint size={17} />
                </div>
                <div className="profile-quick-text-group">
                  <span className="profile-quick-title">My Pets</span>
                  <span className="profile-quick-desc">Manage your pets ({registeredPetsList.length})</span>
                </div>
              </div>

              {/* FAVORITES QUICK ACTION */}
              <div className="profile-quick-action-card" onClick={() => setActiveModal('favorites')}>
                <div className="profile-quick-icon-box" style={{ backgroundColor: 'rgba(239, 68, 68, 0.08)', color: '#EF4444' }}>
                  <Heart size={17} />
                </div>
                <div className="profile-quick-text-group">
                  <span className="profile-quick-title">Favorites</span>
                  <span className="profile-quick-desc">View favorite pets ({favoritesList.length})</span>
                </div>
              </div>

              {/* SAVED QUICK ACTION */}
              <div className="profile-quick-action-card" onClick={() => setActiveModal('saved')}>
                <div className="profile-quick-icon-box" style={{ backgroundColor: 'rgba(139, 92, 246, 0.08)', color: '#8B5CF6' }}>
                  <Bookmark size={17} />
                </div>
                <div className="profile-quick-text-group">
                  <span className="profile-quick-title">Saved</span>
                  <span className="profile-quick-desc">View saved items ({savedList.length + savedProductsList.length})</span>
                </div>
              </div>
            </div>

            {/* DELETE PROFILE ACTION (WITH CONFIRMATION MODAL) */}
            <div
              className="profile-logout-bar"
              style={{
                backgroundColor: '#FFF5F5',
                border: '1px solid #FECACA',
                marginBottom: '8px'
              }}
              onClick={() => {
                setDeleteConfirmedCheck(false);
                setDeleteProfileError('');
                setShowDeleteModal(true);
              }}
            >
              <div className="profile-logout-left">
                <div className="profile-logout-icon-box" style={{ backgroundColor: '#FEE2E2', color: '#DC2626' }}>
                  <Trash2 size={16} />
                </div>
                <span className="profile-logout-text" style={{ color: '#B91C1C' }}>Delete Profile</span>
              </div>
              <ChevronRight size={16} color="#DC2626" />
            </div>

            {/* FULL-WIDTH LOG OUT ACTION */}
            <div className="profile-logout-bar" onClick={onLogout}>
              <div className="profile-logout-left">
                <div className="profile-logout-icon-box">
                  <LogOut size={17} />
                </div>
                <span className="profile-logout-text">Log Out Session</span>
              </div>
              <ChevronRight size={16} color="#EF4444" />
            </div>
          </div>

        </div>

        {/* IN-PAGE PLATFORM TRUST & SUPPORT CARD */}
        <div className="profile-trust-card">
          <div className="profile-trust-card-header">
            <div className="profile-trust-header-info">
              <h3 className="profile-card-title">PetLink Platform Assurance</h3>
              <span className="profile-card-sub">PetLink — Better care for every pet</span>
            </div>
            <div className="profile-trust-links">
              <span className="profile-trust-link" onClick={() => handleMenuClick('Privacy Policy')}>Privacy</span>
              <span className="profile-trust-dot">•</span>
              <span className="profile-trust-link" onClick={() => handleMenuClick('Terms of Service')}>Terms</span>
              <span className="profile-trust-dot">•</span>
              <span className="profile-trust-link" onClick={() => handleMenuClick('Helpdesk')}>Support</span>
            </div>
          </div>

          <div className="profile-trust-grid">
            <div className="profile-trust-item">
              <div className="profile-trust-icon-box">
                <ShieldCheck size={16} />
              </div>
              <div className="profile-trust-text">
                <span className="profile-trust-title">Secure & Private</span>
                <span className="profile-trust-desc">Protected account data</span>
              </div>
            </div>

            <div className="profile-trust-item">
              <div className="profile-trust-icon-box">
                <HeartHandshake size={16} />
              </div>
              <div className="profile-trust-text">
                <span className="profile-trust-title">Trusted Pet Care</span>
                <span className="profile-trust-desc">Clinics & services unified</span>
              </div>
            </div>

            <div className="profile-trust-item">
              <div className="profile-trust-icon-box">
                <Sliders size={16} />
              </div>
              <div className="profile-trust-text">
                <span className="profile-trust-title">Easy to Manage</span>
                <span className="profile-trust-desc">Organized pet records</span>
              </div>
            </div>

            <div className="profile-trust-item">
              <div className="profile-trust-icon-box">
                <LifeBuoy size={16} />
              </div>
              <div className="profile-trust-text">
                <span className="profile-trust-title">PetLink Support</span>
                <span className="profile-trust-desc">Reliable help desk</span>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* FAVORITES, SAVED, REGISTERED PETS OR DYNAMIC ORDERS OVERLAY MODAL */}
      {activeModal !== 'none' && (
        <div className="pet-details-drawer-overlay" onClick={() => setActiveModal('none')}>
          <div className="pet-details-drawer" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '780px', maxHeight: '85vh' }}>
            <div className="pet-drawer-header">
              <h3 className="pet-drawer-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {activeModal === 'orders' ? (
                  <>
                    <ShoppingBag size={20} color="#16A34A" />
                    <span>My Orders &amp; Tracking ({ordersList.length})</span>
                  </>
                ) : activeModal === 'favorites' ? (
                  <>
                    <Heart size={20} color="#EF4444" fill="#EF4444" />
                    <span>My Favorite Companions ({favoritesList.length})</span>
                  </>
                ) : activeModal === 'saved' ? (
                  <>
                    <Bookmark size={20} color="#8B5CF6" fill="#8B5CF6" />
                    <span>My Saved Items ({savedList.length + savedProductsList.length})</span>
                  </>
                ) : (
                  <>
                    <PawPrint size={20} color="#0066CC" fill="#0066CC" />
                    <span>My Registered Pets ({registeredPetsList.length})</span>
                  </>
                )}
              </h3>
              <button type="button" className="pet-drawer-close-btn" onClick={() => setActiveModal('none')}>
                <X size={20} />
              </button>
            </div>

            <div className="profile-items-scroll-grid">
              {activeModal === 'orders' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {/* Track Order by Generated Order ID Search Bar */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleTrackOrderLookup();
                    }}
                    style={{
                      display: 'flex',
                      gap: '8px',
                      padding: '10px 12px',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: '12px',
                      alignItems: 'center'
                    }}
                  >
                    <Search size={16} color="#64748B" style={{ flexShrink: 0 }} />
                    <input
                      type="text"
                      value={trackOrderInput}
                      onChange={(e) => setTrackOrderInput(e.target.value)}
                      placeholder="Track order by Order ID (e.g. PL-COD-123456 or PL-A1B2C3D4)"
                      style={{
                        flex: 1,
                        border: 'none',
                        background: 'transparent',
                        fontSize: '13px',
                        color: '#0F172A',
                        outline: 'none'
                      }}
                    />
                    {trackedOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          setTrackedOrder(null);
                          setTrackOrderInput('');
                          setTrackingError('');
                        }}
                        style={{ border: 'none', background: 'none', color: '#64748B', cursor: 'pointer', padding: '4px' }}
                        title="Clear tracked result"
                      >
                        <X size={14} />
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={trackingLoading}
                      style={{
                        padding: '7px 14px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: '#0066CC',
                        color: '#FFFFFF',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        flexShrink: 0
                      }}
                    >
                      {trackingLoading ? 'Tracking...' : 'Track Order'}
                    </button>
                  </form>

                  {trackingError && (
                    <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: '12.5px', fontWeight: 600 }}>
                      {trackingError}
                    </div>
                  )}

                  {trackedOrder && (
                    <div style={{ padding: '14px', borderRadius: '12px', backgroundColor: '#EFF6FF', border: '1.5px solid #93C5FD' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#0066CC', textTransform: 'uppercase' }}>
                          Tracked Order Result • {trackedOrder.orderCode || `PL-${String(trackedOrder.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`}
                        </span>
                        <span
                          className="profile-order-status-pill"
                          style={{
                            backgroundColor: getOrderStatusLabel(trackedOrder.status).bg,
                            color: getOrderStatusLabel(trackedOrder.status).color
                          }}
                        >
                          {getOrderStatusLabel(trackedOrder.status).text}
                        </span>
                      </div>
                      <div className="order-track-steps">
                        {['Placed', 'Confirmed', 'Shipped', 'Delivered'].map((label, i) => (
                          <div key={label} className={`order-track-step ${i <= getOrderStepIndex(trackedOrder.status) ? 'done' : ''}`}>
                            <div className="order-track-dot">
                              {i <= getOrderStepIndex(trackedOrder.status) ? <CheckCircle2 size={12} /> : <Truck size={11} />}
                            </div>
                            <span>{label}</span>
                          </div>
                        ))}
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#334155', marginTop: '8px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                        <span>
                          <strong>Payment:</strong> {trackedOrder.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Card'}
                        </span>
                        <span>
                          <strong>Total:</strong> {Number(trackedOrder.amount || 0).toLocaleString()} {trackedOrder.currency || 'PKR'}
                        </span>
                      </div>
                      {trackedOrder.shippingAddress?.streetAddress && (
                        <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>
                          <MapPin size={12} style={{ display: 'inline', marginRight: '4px' }} />
                          {trackedOrder.shippingAddress.fullName ? `${trackedOrder.shippingAddress.fullName} — ` : ''}
                          {trackedOrder.shippingAddress.streetAddress}, {trackedOrder.shippingAddress.city}
                        </div>
                      )}
                    </div>
                  )}

                {loadingItems ? (
                  <div className="profile-orders-list">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="profile-order-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <Skeleton width="160px" height="16px" style={{ borderRadius: '4px' }} />
                          <Skeleton width="80px" height="22px" style={{ borderRadius: '999px' }} />
                        </div>
                        <Skeleton width="100%" height="12px" style={{ borderRadius: '4px', marginBottom: '8px' }} />
                        <Skeleton width="70%" height="12px" style={{ borderRadius: '4px' }} />
                      </div>
                    ))}
                  </div>
                ) : ordersList.length === 0 ? (
                  <div className="petlink-empty-state" style={{ minHeight: '200px' }}>
                    <div className="petlink-empty-icon-badge">
                      <Package size={24} />
                    </div>
                    <h4>No confirmed orders yet</h4>
                    <p>Confirmed Cash on Delivery and Paid online card orders will appear here with live progress tracking.</p>
                  </div>
                ) : (
                  <div className="profile-orders-list">
                    {ordersList.map((order) => {
                      const badge = getOrderStatusLabel(order.status);
                      const stepIdx = getOrderStepIndex(order.status);
                      const steps = ['Placed', 'Confirmed', 'Shipped', 'Delivered'];
                      const stepDescriptions = [
                        'Your order has been received.',
                        'Your order is confirmed and being prepared for dispatch.',
                        'Your order has been shipped and is on the way.',
                        'Your order has been delivered.'
                      ];
                      const itemsArr = Array.isArray(order.items) ? order.items : [];
                      const displayCode = order.orderCode || (String(order.referenceId || '').startsWith('PL-') ? order.referenceId : `PL-${String(order.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`);
                      const isExpanded = expandedOrderId === order.id;

                      return (
                        <div
                          key={order.id}
                          className="profile-order-card"
                          style={{ cursor: 'pointer', borderColor: isExpanded ? '#0066CC' : undefined }}
                          onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                        >
                          <div className="profile-order-top">
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span className="profile-order-id" style={{ fontFamily: 'monospace' }}>
                                  {displayCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    try {
                                      navigator.clipboard.writeText(displayCode);
                                      setCopiedCode(displayCode);
                                      setTimeout(() => setCopiedCode(''), 1800);
                                    } catch {}
                                  }}
                                  title="Copy Order ID"
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', border: '1px solid #E2E8F0', background: '#FFFFFF', borderRadius: '6px', padding: '2px 6px', fontSize: '11px', color: '#475569', cursor: 'pointer' }}
                                >
                                  {copiedCode === displayCode ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                                  <span>{copiedCode === displayCode ? 'Copied' : 'Copy'}</span>
                                </button>
                              </div>
                              <span className="profile-order-meta">
                                <Clock size={11} />
                                {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recent'}
                                {' • '}
                                {order.paymentMethod === 'cod'
                                  ? 'Cash on Delivery'
                                  : order.paymentMethod === 'stripe'
                                  ? 'Stripe Card'
                                  : order.paymentMethod === 'safepay'
                                  ? 'Safepay Pakistan'
                                  : 'Online Card'}
                              </span>
                            </div>
                            <span
                              className="profile-order-status-pill"
                              style={{ backgroundColor: badge.bg, color: badge.color }}
                            >
                              {badge.text}
                            </span>
                          </div>

                          {/* 4-Step Visual Order Progress Bar */}
                          <div className="order-track-steps">
                            {steps.map((label, i) => (
                              <div key={label} className={`order-track-step ${i <= stepIdx ? 'done' : ''}`}>
                                <div className="order-track-dot">
                                  {i <= stepIdx ? <CheckCircle2 size={12} /> : <Truck size={11} />}
                                </div>
                                <span>{label}</span>
                              </div>
                            ))}
                          </div>

                          {/* Live Order Progress Detail Banner (Expanded on click) */}
                          <div style={{ fontSize: '12px', color: '#0066CC', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                            <span>Status: {stepDescriptions[stepIdx]}</span>
                            <span style={{ fontSize: '11.5px', color: '#64748B' }}>
                              {isExpanded ? 'Hide Details ▲' : 'Track & Details ▼'}
                            </span>
                          </div>

                          {isExpanded && (
                            <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', marginBottom: '10px', fontSize: '12.5px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                              <div><strong>Order Tracking ID:</strong> <span style={{ fontFamily: 'monospace' }}>{displayCode}</span></div>
                              <div><strong>Current Stage:</strong> {steps[stepIdx]} ({stepIdx + 1} of 4)</div>
                              {order.shippingAddress?.streetAddress ? (
                                <div>
                                  <strong>Delivery Address:</strong> {order.shippingAddress.fullName ? `${order.shippingAddress.fullName}, ` : ''}
                                  {order.shippingAddress.streetAddress}{order.shippingAddress.city ? `, ${order.shippingAddress.city}` : ''}
                                  {order.shippingAddress.phone ? ` (${order.shippingAddress.phone})` : ''}
                                </div>
                              ) : (
                                <div><strong>Delivery Address:</strong> Standard PetLink Delivery</div>
                              )}
                            </div>
                          )}

                          {/* Items Summary */}
                          <div className="profile-order-items">
                            {itemsArr.map((it, idx) => (
                              <div key={idx} className="profile-order-item-row">
                                <span>
                                  <strong>{it.name}</strong> × {it.quantity || 1}
                                </span>
                                <span>{Number(it.itemTotal || (it.unitPrice || 0) * (it.quantity || 1)).toLocaleString()} PKR</span>
                              </div>
                            ))}
                          </div>

                          <div className="profile-order-footer">
                            <span>{order.paymentMethod === 'cod' ? 'Payable on Delivery' : 'Total Paid'}</span>
                            <strong>{Number(order.amount || 0).toLocaleString()} {order.currency || 'PKR'}</strong>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                </div>
              ) : loadingItems ? (
                <div className="profile-pets-grid">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="profile-mini-pet-card" style={{ padding: '0 0 10px 0' }}>
                      <Skeleton width="100%" height="140px" style={{ borderRadius: '12px 12px 0 0' }} />
                      <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <Skeleton width="60%" height="16px" style={{ borderRadius: '4px' }} />
                        <Skeleton width="40%" height="12px" style={{ borderRadius: '4px' }} />
                        <Skeleton width="50%" height="14px" style={{ borderRadius: '4px', marginTop: '4px' }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : activeModal === 'saved' ? (
                savedList.length === 0 && savedProductsList.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748B' }}>
                    <p style={{ fontSize: '14px', fontWeight: '600' }}>No saved pets or products yet.</p>
                    <span style={{ fontSize: '12px' }}>
                      Heart any product in the Pet Store or bookmark pets in the Marketplace to sync them across Web and Mobile.
                    </span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    {savedProductsList.length > 0 && (
                      <div>
                        <h4 style={{ margin: '0 0 10px', fontSize: '13px', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Saved Store Products ({savedProductsList.length})
                        </h4>
                        <div className="profile-pets-grid">
                          {savedProductsList.map((prod) => {
                            const prodId = prod._id || prod.id;
                            const price = Number(prod.salePrice || prod.regularPrice || prod.price || 0);
                            const img = Array.isArray(prod.images) && prod.images[0] ? prod.images[0] : null;
                            return (
                              <div key={prodId} className="profile-mini-pet-card">
                                <div className="profile-mini-pet-img-box" style={{ backgroundColor: '#F8FAFC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  {img ? (
                                    <img src={img} alt={prod.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                  ) : (
                                    <Package size={32} color="#94A3B8" />
                                  )}
                                  <button
                                    type="button"
                                    className="profile-mini-remove-btn"
                                    onClick={(e) => handleRemoveSavedProduct(e, prodId)}
                                    title="Remove from saved products"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                                <div className="profile-mini-pet-info">
                                  <h4 className="profile-mini-pet-name">{prod.name}</h4>
                                  <span className="profile-mini-pet-sub">{prod.brand || prod.category || 'Pet Store'}</span>
                                  <div className="profile-mini-pet-price-row">
                                    <span className="profile-mini-price" style={{ color: '#0066CC' }}>
                                      PKR {price.toLocaleString()}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {savedList.length > 0 && (
                      <div>
                        <h4 style={{ margin: '0 0 10px', fontSize: '13px', fontWeight: 800, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Saved Marketplace Pets ({savedList.length})
                        </h4>
                        <div className="profile-pets-grid">
                          {savedList.map((pet) => {
                            const petId = pet._id || pet.id;
                            return (
                              <div key={petId} className="profile-mini-pet-card">
                                <div className="profile-mini-pet-img-box">
                                  <PetImage src={pet.image} imageSettings={pet.imageSettings} type="card" style={{ height: '100%' }} />
                                  <button
                                    type="button"
                                    className="profile-mini-remove-btn"
                                    onClick={(e) => handleRemoveSaved(e, petId)}
                                    title="Remove saved pet"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                                <div className="profile-mini-pet-info">
                                  <h4 className="profile-mini-pet-name">{pet.name}</h4>
                                  <span className="profile-mini-pet-sub">{pet.breed} • {pet.species}</span>
                                  <div className="profile-mini-pet-price-row">
                                    <span className="profile-mini-price">
                                      {pet.activeStatus === 'FOR_SALE'
                                        ? (pet.price ? `${pet.price.toLocaleString()} PKR` : 'Call for Price')
                                        : pet.activeStatus === 'FOR_ADOPTION'
                                        ? 'Free Adoption'
                                        : (pet.gender || 'Registered')}
                                    </span>
                                    <div className="profile-mini-actions">
                                      <button
                                        type="button"
                                        className="profile-mini-action-icon"
                                        onClick={() => setQuickViewPet(pet)}
                                        title="Quick View"
                                      >
                                        <Eye size={13} />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )
              ) : (activeModal === 'favorites' ? favoritesList : registeredPetsList).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748B' }}>
                  <p style={{ fontSize: '14px', fontWeight: '600' }}>
                    {activeModal === 'favorites' 
                      ? 'No favorite companions saved yet.' 
                      : activeModal === 'saved'
                      ? 'No pets saved yet.'
                      : 'No pets registered yet.'}
                  </p>
                  <span style={{ fontSize: '12px' }}>
                    {activeModal === 'favorites'
                      ? 'Click the heart icon on any marketplace pet listing to add it to your favorites.'
                      : activeModal === 'saved'
                      ? 'Click the bookmark icon on any marketplace pet listing to save it for later.'
                      : 'You have not registered any pet profiles yet.'}
                  </span>
                </div>
              ) : (
                <div className="profile-pets-grid">
                  {(activeModal === 'favorites' ? favoritesList : activeModal === 'saved' ? savedList : registeredPetsList).map((pet) => {
                    const petId = pet._id || pet.id;
                    return (
                      <div key={petId} className="profile-mini-pet-card">
                        <div className="profile-mini-pet-img-box">
                          <PetImage src={pet.image} imageSettings={pet.imageSettings} type="card" style={{ height: '100%' }} />
                          <button 
                            type="button" 
                            className="profile-mini-remove-btn"
                            onClick={(e) => {
                              if (activeModal === 'favorites') handleRemoveFavorite(e, petId);
                              else if (activeModal === 'saved') handleRemoveSaved(e, petId);
                              else handleRemoveRegisteredPet(e, petId);
                            }}
                            title={activeModal === 'pets' ? "Delete pet profile" : "Remove item"}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>

                        <div className="profile-mini-pet-info">
                          <h4 className="profile-mini-pet-name">{pet.name}</h4>
                          <span className="profile-mini-pet-sub">{pet.breed} • {pet.species}</span>
                          <div className="profile-mini-pet-price-row">
                            <span className="profile-mini-price">
                              {pet.activeStatus === 'FOR_SALE'
                                ? (pet.price ? `${pet.price.toLocaleString()} PKR` : 'Call for Price')
                                : pet.activeStatus === 'FOR_ADOPTION'
                                ? 'Free Adoption'
                                : (pet.gender || 'Registered')}
                            </span>
                            <div className="profile-mini-actions">
                              <button 
                                type="button" 
                                className="profile-mini-action-icon"
                                onClick={() => setQuickViewPet(pet)}
                                title="Quick View"
                              >
                                <Eye size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pet-modal-actions">
              <button type="button" className="pet-modal-btn-cancel" onClick={() => setActiveModal('none')}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK VIEW SUB-MODAL */}
      {quickViewPet && (
        <div className="pet-details-drawer-overlay" onClick={() => setQuickViewPet(null)} style={{ zIndex: 10050 }}>
          <div className="pet-details-drawer" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px', borderRadius: '20px', zIndex: 10051 }}>
            <div className="pet-drawer-header">
              <h3 className="pet-drawer-title">{quickViewPet.name} Quick Overview</h3>
              <button type="button" className="pet-drawer-close-btn" onClick={() => setQuickViewPet(null)}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
              <div style={{ width: '130px', height: '130px', borderRadius: '12px', overflow: 'hidden', flexShrink: 0 }}>
                <PetImage src={quickViewPet.image} imageSettings={quickViewPet.imageSettings} type="card" style={{ height: '100%' }} />
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <h4 style={{ fontSize: '18px', fontWeight: '800', color: '#0F172A', margin: 0 }}>{quickViewPet.name}</h4>
                <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>{quickViewPet.breed} • {quickViewPet.species}</p>
                <div style={{ marginTop: '4px' }}>
                  {quickViewPet.activeStatus === 'FOR_SALE' ? (
                    <span style={{ fontSize: '16px', fontWeight: '800', color: '#10B981' }}>
                      {quickViewPet.price ? `${quickViewPet.price.toLocaleString()} PKR` : 'Call for Price'}
                    </span>
                  ) : quickViewPet.activeStatus === 'FOR_ADOPTION' ? (
                    <span style={{ fontSize: '12px', fontWeight: '800', color: '#EA580C', backgroundColor: '#FFEDD5', padding: '3px 8px', borderRadius: '6px' }}>
                      Free Adoption
                    </span>
                  ) : (
                    <span style={{ fontSize: '12px', fontWeight: '800', color: '#0066CC', backgroundColor: 'rgba(0, 102, 204, 0.08)', padding: '3px 8px', borderRadius: '6px' }}>
                      Registered Pet
                    </span>
                  )}
                </div>
                <p style={{ fontSize: '12px', color: '#334155', margin: '4px 0 0 0' }}>
                  <MapPin size={12} style={{ display: 'inline', marginRight: '4px' }} />
                  {quickViewPet.city || 'Lahore'}, {quickViewPet.province || 'Punjab'}
                </p>
              </div>
            </div>

            <div className="pet-card-rows-list" style={{ marginBottom: '20px' }}>
              <div className="pet-row-item">
                <span className="pet-row-label">Age</span>
                <span className="pet-row-val">{quickViewPet.age || 'Unknown'}</span>
              </div>
              <div className="pet-row-item">
                <span className="pet-row-label">Gender</span>
                <span className="pet-row-val">{quickViewPet.gender || 'Unknown'}</span>
              </div>
              <div className="pet-row-item">
                <span className="pet-row-label">Vaccination</span>
                <span className="pet-row-val">{quickViewPet.isVaccinated ? 'Vaccinated' : 'Not Vaccinated'}</span>
              </div>
            </div>

            <div className="pet-modal-actions">
              <button type="button" className="pet-modal-btn-cancel" onClick={() => setQuickViewPet(null)}>
                Close
              </button>
              {onViewPetDetails && (
                <button 
                  type="button" 
                  className="pet-modal-btn-save" 
                  style={{ backgroundColor: '#0066CC', color: '#FFFFFF', border: 'none', padding: '8px 16px', borderRadius: '8px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  onClick={() => {
                    const targetId = quickViewPet._id || quickViewPet.id;
                    setQuickViewPet(null);
                    setActiveModal('none');
                    onViewPetDetails(targetId);
                  }}
                >
                  View Details
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DELETE PROFILE CONFIRMATION MODAL WITH MANDATORY CHECKBOX */}
      {showDeleteModal && (
        <div
          className="pet-details-drawer-overlay"
          onClick={() => !deletingProfile && setShowDeleteModal(false)}
          style={{ zIndex: 10060 }}
        >
          <div
            className="pet-details-drawer"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '460px', borderRadius: '18px', zIndex: 10061, padding: '24px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: '#FEE2E2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#0F172A' }}>Delete Your Profile?</h3>
                  <span style={{ fontSize: '12px', color: '#64748B' }}>This action is permanent</span>
                </div>
              </div>
              <button
                type="button"
                className="pet-drawer-close-btn"
                onClick={() => !deletingProfile && setShowDeleteModal(false)}
                disabled={deletingProfile}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '13.5px', color: '#475569', lineHeight: 1.55, margin: '0 0 14px' }}>
              Deleting your PetLink account will permanently remove your profile, registered pets, saved addresses, chats, and notifications. You will be signed out immediately.
            </p>

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                padding: '12px',
                borderRadius: '10px',
                backgroundColor: '#FEF2F2',
                border: '1px solid #FECACA',
                cursor: 'pointer',
                marginBottom: '14px'
              }}
            >
              <input
                type="checkbox"
                checked={deleteConfirmedCheck}
                onChange={(e) => setDeleteConfirmedCheck(e.target.checked)}
                disabled={deletingProfile}
                style={{ marginTop: '2px', width: '16px', height: '16px', accentColor: '#DC2626', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '12.5px', color: '#991B1B', fontWeight: 600, lineHeight: 1.45 }}>
                I understand that deleting my PetLink profile is permanent and cannot be undone.
              </span>
            </label>

            {deleteProfileError && (
              <div style={{ padding: '9px 12px', borderRadius: '8px', backgroundColor: '#FEF2F2', color: '#B91C1C', fontSize: '12.5px', fontWeight: 600, marginBottom: '12px' }}>
                {deleteProfileError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="pet-modal-btn-cancel"
                onClick={() => setShowDeleteModal(false)}
                disabled={deletingProfile}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!deleteConfirmedCheck || deletingProfile}
                onClick={handleConfirmDeleteProfile}
                style={{
                  padding: '9px 16px',
                  borderRadius: '9px',
                  border: 'none',
                  backgroundColor: !deleteConfirmedCheck || deletingProfile ? '#FCA5A5' : '#DC2626',
                  color: '#FFFFFF',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: !deleteConfirmedCheck || deletingProfile ? 'not-allowed' : 'pointer'
                }}
              >
                {deletingProfile ? 'Deleting...' : 'Delete Profile'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
