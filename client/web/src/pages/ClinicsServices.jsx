import API_URL from '@/config';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Search, MapPin, Star, Calendar, Activity, 
  Clock, ShieldAlert, Heart, Eye, AlertCircle, X,
  MessageSquare, Filter, RefreshCw, Phone, Globe, Navigation, Map as MapIcon
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

const PAKISTAN_CITIES = [
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Quetta',
  'Gujranwala',
  'Sialkot'
];

export default function ClinicsServices({ user, onViewDetails }) {
  const [activeTab, setActiveTab] = useState('discovery');
  const [rawClinics, setRawClinics] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // User location states
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [locPermission, setLocPermission] = useState('prompt');

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [customCityInput, setCustomCityInput] = useState('');
  const [emergencyFilter, setEmergencyFilter] = useState(false);
  const [ratingFilter, setRatingFilter] = useState('');
  const [distanceLimit, setDistanceLimit] = useState(25);

  // Interactive live map preview state
  const [showLiveMap, setShowLiveMap] = useState(false);
  const [focusedClinic, setFocusedClinic] = useState(null);

  // Chat window state for appointments
  const [activeApptChat, setActiveApptChat] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');

  const fetchSeqRef = useRef(0);

  const requestLocation = (clearCity = false) => {
    if (clearCity) {
      setCityFilter('');
      setCustomCityInput('');
    }
    if (!navigator.geolocation) {
      setLocPermission('denied');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);
        setLocPermission('granted');
      },
      (error) => {
        setLocPermission('denied');
        console.log('Geolocation permission denied or error:', error.message);
      }
    );
  };

  useEffect(() => {
    requestLocation(false);
  }, []);

  // Fetch live clinics from backend (does NOT re-trigger on client-side searchTerm keystrokes)
  const fetchClinics = async () => {
    const reqId = ++fetchSeqRef.current;
    try {
      setLoading(true);
      setErrorMsg('');
      const params = new URLSearchParams();
      if (latitude && longitude) {
        params.set('lat', String(latitude));
        params.set('lng', String(longitude));
        params.set('distanceLimit', String(distanceLimit));
      } else {
        params.set('distanceLimit', String(distanceLimit));
      }
      if (cityFilter) {
        params.set('city', cityFilter);
      }
      if (emergencyFilter) {
        params.set('providesEmergency', 'true');
      }
      if (ratingFilter) {
        params.set('rating', ratingFilter);
      }

      const res = await fetch(`${API_URL}/api/clinics/nearby?${params.toString()}`);
      if (reqId !== fetchSeqRef.current) return;

      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setRawClinics(list);
        if (list.length > 0) {
          setFocusedClinic((prev) =>
            prev && list.some((item) => item.googlePlaceId === prev.googlePlaceId) ? prev : list[0]
          );
        } else {
          setFocusedClinic(null);
        }
      } else {
        setErrorMsg('Unable to reach live clinic discovery service. Please try refreshing.');
      }
    } catch (err) {
      if (reqId === fetchSeqRef.current) {
        console.error(err);
        setErrorMsg('Network error loading nearby veterinary clinics.');
      }
    } finally {
      if (reqId === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  };

  // Instant client-side search filtering without flashing the loader
  const clinics = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rawClinics;
    return rawClinics.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.formattedAddress || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [rawClinics, searchTerm]);

  // Fetch user appointments
  const fetchAppointments = async () => {
    if (!user || !user._id) return;
    try {
      const res = await fetch(`${API_URL}/api/clinics/appointments/user`, {
        headers: { 'x-requester-id': user._id }
      });
      if (res.ok) {
        const data = await res.json();
        setAppointments(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Fetch saved clinics
  const fetchWishlist = async () => {
    if (!user || !user._id) return;
    try {
      const res = await fetch(`${API_URL}/api/clinics/wishlist`, {
        headers: { 'x-requester-id': user._id }
      });
      if (res.ok) {
        const data = await res.json();
        setWishlistIds(data.map(c => c.googlePlaceId));
      }
    } catch (err) {
      console.log(err);
    }
  };

  useEffect(() => {
    fetchClinics();
  }, [latitude, longitude, cityFilter, emergencyFilter, ratingFilter, distanceLimit]);

  useEffect(() => {
    if (activeTab === 'appointments') {
      fetchAppointments();
    } else {
      fetchWishlist();
    }
  }, [activeTab]);

  // Toggle clinic wishlist
  const handleToggleWishlist = async (googlePlaceId, e) => {
    e.stopPropagation();
    if (!user || !user._id) return;
    try {
      const res = await fetch(`${API_URL}/api/clinics/wishlist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-requester-id': user._id
        },
        body: JSON.stringify({ googlePlaceId })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.wishlisted) {
          setWishlistIds([...wishlistIds, googlePlaceId]);
        } else {
          setWishlistIds(wishlistIds.filter(id => id !== googlePlaceId));
        }
      }
    } catch (err) {
      console.log(err);
    }
  };

  // Cancel appointment
  const handleCancelAppointment = async (apptId) => {
    if (!window.confirm('Are you sure you want to cancel this veterinary appointment?')) return;
    try {
      const res = await fetch(`${API_URL}/api/clinics/appointments/${apptId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-requester-id': user._id
        },
        body: JSON.stringify({ status: 'Cancelled' })
      });
      if (res.ok) {
        fetchAppointments();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Chat window load
  const loadChat = async (appt) => {
    setActiveApptChat(appt);
    try {
      const res = await fetch(`${API_URL}/api/clinics/messages/${appt.id}`);
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !activeApptChat) return;
    try {
      const res = await fetch(`${API_URL}/api/clinics/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-requester-id': user._id
        },
        body: JSON.stringify({
          appointmentId: activeApptChat.id,
          receiverId: activeApptChat.clinicId,
          message: newMessage.trim()
        })
      });
      if (res.ok) {
        const msg = await res.json();
        setChatMessages([...chatMessages, msg]);
        setNewMessage('');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleResetFilters = () => {
    setCityFilter('');
    setCustomCityInput('');
    setEmergencyFilter(false);
    setRatingFilter('');
    setDistanceLimit(25);
    setSearchTerm('');
  };

  const handleApplyCustomCity = (e) => {
    e.preventDefault();
    if (customCityInput.trim()) {
      setCityFilter(customCityInput.trim());
    }
  };

  const buildOsmEmbedUrl = (clinic) => {
    if (!clinic || clinic.latitude === null || clinic.longitude === null || clinic.latitude === undefined || clinic.longitude === undefined) {
      return null;
    }
    const latNum = parseFloat(clinic.latitude);
    const lngNum = parseFloat(clinic.longitude);
    if (isNaN(latNum) || isNaN(lngNum)) return null;
    const d = 0.015;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${(lngNum - d).toFixed(5)},${(latNum - d).toFixed(5)},${(lngNum + d).toFixed(5)},${(latNum + d).toFixed(5)}&layer=mapnik&marker=${latNum.toFixed(5)},${lngNum.toFixed(5)}`;
  };

  const activeMapClinic = focusedClinic || clinics.find((c) => c.latitude && c.longitude) || null;
  const activeMapEmbedUrl = buildOsmEmbedUrl(activeMapClinic);

  const renderStars = (rating) => {
    if (!rating) return <span style={{ fontSize: '11px', color: '#94A3B8' }}>Live map listing</span>;
    return (
      <div style={{ display: 'flex', gap: '2px', alignItems: 'center' }}>
        {[...Array(5)].map((_, i) => (
          <Star key={i} size={12} fill={i < Math.round(rating) ? '#F59E0B' : 'none'} color="#F59E0B" />
        ))}
      </div>
    );
  };

  return (
    <div
      className="marketplace-container"
      style={{
        display: 'block',
        overflowY: 'auto',
        overflowX: 'hidden',
        paddingRight: '8px',
        paddingBottom: '36px',
        scrollbarGutter: 'stable'
      }}
    >
      {/* Top Banner */}
      <div className="market-hero-banner" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', color: '#FFFFFF', marginBottom: '16px' }}>
        <div className="market-hero-content" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
          <div>
            <Badge className="market-hero-badge">Live Clinic Discovery</Badge>
            <h2 className="market-hero-title" style={{ color: '#FFFFFF' }}>Find Real-World Clinics Near You</h2>
            <p className="market-hero-subtitle" style={{ color: '#CBD5E1' }}>
              Discover real veterinary hospitals and PetLink partner clinics with live GPS &amp; city matching.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              onClick={() => requestLocation(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.25)', backgroundColor: 'rgba(255,255,255,0.1)', color: '#FFFFFF', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
            >
              <Navigation size={14} />
              <span>{locPermission === 'granted' && !cityFilter ? 'Using Live GPS' : 'Use My GPS'}</span>
            </button>
            <button
              onClick={() => setShowLiveMap((prev) => !prev)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.25)', backgroundColor: showLiveMap ? '#2563EB' : 'rgba(255,255,255,0.1)', color: '#FFFFFF', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
            >
              <MapIcon size={14} />
              <span>{showLiveMap ? 'Hide Live Map' : 'Show Live Map'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Geolocation permission indicator */}
      {locPermission === 'denied' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 20px', backgroundColor: '#FFFBEB', borderLeft: '4px solid #D97706', borderRadius: '8px', marginBottom: '24px' }}>
          <AlertCircle size={20} color="#D97706" />
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontSize: '13px', fontWeight: '700', color: '#B45309' }}>Location access is disabled</p>
            <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#D97706' }}>
              Using default area queries. Enter your city or area manually to find clinics.
            </p>
          </div>
          <button onClick={() => requestLocation(true)} style={{ padding: '6px 12px', backgroundColor: '#FFFFFF', border: '1px solid #D97706', borderRadius: '6px', fontSize: '11px', fontWeight: '600', color: '#B45309', cursor: 'pointer' }}>
            Allow GPS
          </button>
        </div>
      )}

      {/* Tab toggle */}
      <div style={{ display: 'flex', borderBottom: '2px solid #E2E8F0', marginBottom: '24px', gap: '24px' }}>
        <button 
          onClick={() => { setActiveTab('discovery'); setActiveApptChat(null); }}
          style={{ padding: '12px 4px', border: 'none', background: 'none', borderBottom: activeTab === 'discovery' ? '2px solid var(--color-primary)' : 'none', color: activeTab === 'discovery' ? 'var(--color-primary)' : '#64748B', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
        >
          Find Clinics
        </button>
        <button 
          onClick={() => setActiveTab('appointments')}
          style={{ padding: '12px 4px', border: 'none', background: 'none', borderBottom: activeTab === 'appointments' ? '2px solid var(--color-primary)' : 'none', color: activeTab === 'appointments' ? 'var(--color-primary)' : '#64748B', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
        >
          My Appointments
        </button>
      </div>

      {activeTab === 'discovery' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6">
          
          {/* Filters sidebar */}
          <aside style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '20px', height: 'fit-content' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Filter size={16} />
                <h3 style={{ fontSize: '14px', fontWeight: '700', color: '#0F172A', margin: 0 }}>Filter Criteria</h3>
              </div>
              {(cityFilter || emergencyFilter || ratingFilter || searchTerm) && (
                <button
                  onClick={handleResetFilters}
                  style={{ border: 'none', background: 'none', color: 'var(--color-primary)', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Reset
                </button>
              )}
            </div>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Search by City</label>
            <select 
              value={PAKISTAN_CITIES.includes(cityFilter) ? cityFilter : ''} 
              onChange={(e) => { setCityFilter(e.target.value); setCustomCityInput(''); }}
              style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #CBD5E1', marginBottom: '10px', outline: 'none' }}
            >
              <option value="">{locPermission === 'granted' ? 'Near My Live GPS' : 'Default (Lahore)'}</option>
              {PAKISTAN_CITIES.map((cityName) => (
                <option key={cityName} value={cityName}>{cityName}</option>
              ))}
            </select>

            <form onSubmit={handleApplyCustomCity} style={{ display: 'flex', gap: '6px', marginBottom: '16px' }}>
              <input
                type="text"
                value={customCityInput}
                onChange={(e) => setCustomCityInput(e.target.value)}
                placeholder="Any other city..."
                style={{ flex: 1, minWidth: 0, padding: '8px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px', outline: 'none' }}
              />
              <button
                type="submit"
                style={{ padding: '8px 10px', borderRadius: '8px', border: 'none', backgroundColor: '#0F172A', color: '#FFFFFF', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}
              >
                Go
              </button>
            </form>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Search Radius (KM)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
              <input 
                type="range" 
                min="5" 
                max="35" 
                step="5" 
                value={distanceLimit} 
                onChange={(e) => setDistanceLimit(parseInt(e.target.value, 10))} 
                style={{ flex: 1 }}
              />
              <span style={{ fontSize: '12px', fontWeight: '700' }}>{distanceLimit}km</span>
            </div>

            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Minimum Rating</label>
            <select 
              value={ratingFilter} 
              onChange={(e) => setRatingFilter(e.target.value)}
              style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #CBD5E1', marginBottom: '16px', outline: 'none' }}
            >
              <option value="">Any Rating (All Live Clinics)</option>
              <option value="4.5">4.5+ Stars (Rated Only)</option>
              <option value="4.0">4.0+ Stars (Rated Only)</option>
              <option value="3.5">3.5+ Stars (Rated Only)</option>
            </select>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155', fontWeight: '600' }}>
              <input 
                type="checkbox" 
                checked={emergencyFilter} 
                onChange={(e) => setEmergencyFilter(e.target.checked)}
                style={{ width: '16px', height: '16px' }}
              />
              <span>24/7 Emergency Care</span>
            </label>
          </aside>

          {/* Results Area */}
          <div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
              <div className="market-search-box" style={{ flex: 1, minWidth: '220px', marginBottom: 0 }}>
                <Search size={18} />
                <input 
                  type="text" 
                  value={searchTerm} 
                  onChange={(e) => setSearchTerm(e.target.value)} 
                  placeholder="Filter clinics by hospital name, street, or phone..." 
                  style={{ width: '100%' }}
                />
              </div>
              <button
                onClick={fetchClinics}
                disabled={loading}
                style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 14px', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#FFFFFF', color: '#334155', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
              >
                <RefreshCw size={14} className={loading ? 'spinner-loader' : ''} />
                <span>Refresh</span>
              </button>
            </div>

            {/* Live Discovery Status Pill */}
            {!loading && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '16px', padding: '10px 14px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', fontSize: '12px', color: '#475569' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: clinics.length > 0 ? '#10B981' : '#F59E0B', display: 'inline-block' }} />
                  <span>
                    Showing <strong>{clinics.length}</strong> live veterinary {clinics.length === 1 ? 'clinic' : 'clinics'} {cityFilter ? `in ${cityFilter}` : (locPermission === 'granted' ? `within ${distanceLimit}km of your GPS` : 'in Lahore')}
                  </span>
                </div>
                {ratingFilter && (
                  <button
                    onClick={() => setRatingFilter('')}
                    style={{ border: 'none', background: '#EFF6FF', color: '#1D4ED8', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Clear rating filter to see all live listings
                  </button>
                )}
              </div>
            )}

            {/* Interactive Live Map Panel */}
            {showLiveMap && activeMapEmbedUrl && (
              <div style={{ marginBottom: '20px', borderRadius: '12px', overflow: 'hidden', border: '1px solid #CBD5E1', backgroundColor: '#FFFFFF' }}>
                <div style={{ padding: '10px 16px', backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '700', color: '#0F172A' }}>
                    <MapPin size={15} color="#2563EB" />
                    <span>{activeMapClinic.name}</span>
                    <span style={{ fontWeight: '400', color: '#64748B', fontSize: '12px' }}>— {activeMapClinic.formattedAddress}</span>
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${activeMapClinic.latitude},${activeMapClinic.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: '12px', fontWeight: '700', color: '#2563EB', textDecoration: 'none' }}
                  >
                    Open Directions →
                  </a>
                </div>
                <iframe
                  title={`Live map for ${activeMapClinic.name}`}
                  src={activeMapEmbedUrl}
                  style={{ width: '100%', height: '260px', border: 0, display: 'block' }}
                  loading="lazy"
                />
              </div>
            )}

            {errorMsg && (
              <div style={{ padding: '12px 16px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', color: '#991B1B', fontSize: '13px', marginBottom: '16px' }}>
                {errorMsg}
              </div>
            )}

            {loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '64px' }}>
                <RefreshCw size={32} className="spinner-loader" style={{ color: 'var(--color-primary)' }} />
                <p style={{ marginTop: '16px', color: '#64748B', fontSize: '13px' }}>Discovering real local clinics...</p>
              </div>
            ) : clinics.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '64px', border: '1px dashed #CBD5E1', borderRadius: '12px', backgroundColor: '#FFFFFF' }}>
                <Activity size={36} color="#94A3B8" />
                <p style={{ marginTop: '12px', fontSize: '14px', color: '#64748B' }}>No veterinary clinics matched your current filters.</p>
                {(cityFilter || emergencyFilter || ratingFilter || searchTerm) && (
                  <button
                    onClick={handleResetFilters}
                    style={{ marginTop: '12px', padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: 'var(--color-primary)', color: '#FFFFFF', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Show All Live Clinics
                  </button>
                )}
              </div>
            ) : (
              <div className="market-grid">
                {clinics.map(c => {
                  const saved = wishlistIds.includes(c.googlePlaceId);
                  const directionsHref = c.latitude && c.longitude
                    ? `https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.name} ${c.formattedAddress}`)}`;
                  return (
                    <Card key={c.googlePlaceId} className="pet-card fade-in">
                      <div className="pet-card-image-wrapper">
                        <img 
                          src={c.photo || 'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&q=80&w=320'} 
                          alt={c.name} 
                          className="pet-card-image"
                        />
                        <button 
                          className="pet-card-fav-btn" 
                          onClick={(e) => handleToggleWishlist(c.googlePlaceId, e)}
                        >
                          <Heart size={16} fill={saved ? '#EF4444' : 'none'} color={saved ? '#EF4444' : '#64748B'} />
                        </button>
                      </div>

                      <CardContent className="pet-card-content" style={{ padding: '20px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                          <h3 className="pet-card-name" style={{ fontSize: '16px', fontWeight: '700', flex: 1 }}>{c.name}</h3>
                          {c.connected ? (
                            <Badge variant="success">PetLink Connected</Badge>
                          ) : (
                            <Badge variant="secondary">Live Directory</Badge>
                          )}
                        </div>

                        <div className="pet-card-location" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#64748B', marginTop: '6px' }}>
                          <MapPin size={12} style={{ flexShrink: 0 }} />
                          <span>{c.formattedAddress}</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {renderStars(c.rating)}
                            {c.rating && (
                              <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>({c.reviewCount})</span>
                            )}
                          </div>
                          {c.openNow === true && (
                            <span style={{ fontSize: '11px', fontWeight: '700', color: '#059669', backgroundColor: '#ECFDF5', padding: '2px 8px', borderRadius: '999px' }}>
                              Open Now
                            </span>
                          )}
                        </div>

                        {c.distance !== null && c.distance !== undefined && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--color-primary)', fontWeight: '700', marginTop: '10px' }}>
                            <Activity size={12} />
                            <span>{parseFloat(c.distance).toFixed(1)} km away</span>
                          </div>
                        )}

                        {c.providesEmergency && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#EF4444', backgroundColor: '#FEF2F2', padding: '4px 8px', borderRadius: '6px', marginTop: '8px', width: 'fit-content', fontWeight: '700' }}>
                            <ShieldAlert size={12} />
                            <span>Emergency Room Available</span>
                          </div>
                        )}

                        <Separator style={{ margin: '14px 0' }} />

                        <div className="pet-card-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <div>
                            {c.connected ? (
                              <>
                                <span style={{ fontSize: '11px', color: '#64748B', textTransform: 'uppercase', display: 'block' }}>Consultation Fee</span>
                                <strong style={{ fontSize: '16px', color: '#0f172a' }}>{c.startingFee} PKR</strong>
                              </>
                            ) : (
                              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                                {c.phone && (
                                  <a href={`tel:${c.phone}`} style={{ color: '#334155', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '600', textDecoration: 'none' }} title={`Call ${c.phone}`}>
                                    <Phone size={15} />
                                    <span>Call</span>
                                  </a>
                                )}
                                {c.latitude && c.longitude && (
                                  <button
                                    type="button"
                                    onClick={() => { setFocusedClinic(c); setShowLiveMap(true); }}
                                    style={{ border: 'none', background: 'none', color: '#2563EB', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', padding: 0 }}
                                    title="Pin on live map"
                                  >
                                    <MapIcon size={15} />
                                    <span>Map</span>
                                  </button>
                                )}
                                <a href={directionsHref} target="_blank" rel="noopener noreferrer" style={{ color: '#64748B', display: 'flex', alignItems: 'center' }} title="Get Directions">
                                  <Navigation size={15} />
                                </a>
                                {c.website && (
                                  <a href={c.website} target="_blank" rel="noopener noreferrer" style={{ color: '#64748B', display: 'flex', alignItems: 'center' }} title="Visit Website">
                                    <Globe size={15} />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>

                          <button 
                            className="btn btn-primary"
                            onClick={() => onViewDetails(c.googlePlaceId)}
                            style={{ padding: '8px 16px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                          >
                            <span>{c.connected ? 'View & Book' : 'Details'}</span>
                            <Eye size={12} />
                          </button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* User Appointments Tab layout */
        <div style={{ display: 'grid', gridTemplateColumns: activeApptChat ? '1.2fr 1fr' : '1fr', gap: '24px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px' }}>My Clinic Appointments</h3>
            {appointments.length === 0 ? (
              <div style={{ padding: '48px', border: '1px dashed #CBD5E1', borderRadius: '12px', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                <Calendar size={32} color="#94A3B8" />
                <p style={{ marginTop: '12px', color: '#64748B' }}>No veterinary appointments scheduled yet.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {appointments.map(a => (
                  <Card key={a.id} style={{ border: '1px solid #E2E8F0' }}>
                    <CardContent style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                      <div>
                        <h4 style={{ margin: '0 0 4px 0', fontSize: '15px', fontWeight: '700' }}>{a.clinicName}</h4>
                        <p style={{ margin: 0, fontSize: '12px', color: '#64748B' }}>{a.clinicAddress}, {a.clinicCity}</p>
                        
                        <div style={{ display: 'flex', gap: '16px', marginTop: '10px' }}>
                          <span style={{ fontSize: '13px' }}><strong>Pet:</strong> {a.petName}</span>
                          <span style={{ fontSize: '13px' }}><strong>Service:</strong> {a.serviceName}</span>
                          {a.doctorName && <span style={{ fontSize: '13px' }}><strong>Doctor:</strong> {a.doctorName}</span>}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '10px', fontSize: '12px', color: '#475569' }}>
                          <Clock size={12} />
                          <span>{new Date(a.appointmentDate).toLocaleDateString()} at {a.appointmentTime}</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                        <Badge variant={
                          a.status === 'Confirmed' ? 'success' :
                          a.status === 'Pending' ? 'warning' :
                          a.status === 'Cancelled' ? 'secondary' : 'default'
                        }>
                          {a.status}
                        </Badge>
                        <strong style={{ fontSize: '14px', color: '#0F172A' }}>{a.servicePrice || 1000} PKR</strong>

                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                          <button 
                            onClick={() => loadChat(a)}
                            style={{ padding: '6px 12px', backgroundColor: '#F1F5F9', border: '1px solid #CBD5E1', borderRadius: '6px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                          >
                            <MessageSquare size={12} />
                            <span>Message</span>
                          </button>
                          {['Pending', 'Confirmed'].includes(a.status) && (
                            <button 
                              onClick={() => handleCancelAppointment(a.id)}
                              style={{ padding: '6px 12px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#EF4444', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Chat Window */}
          {activeApptChat && (
            <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', display: 'flex', flexDirection: 'column', height: '500px' }}>
              <div style={{ padding: '16px', borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700' }}>Chat with {activeApptChat.clinicName}</h4>
                  <small style={{ color: '#64748B' }}>Regarding appointment for {activeApptChat.petName}</small>
                </div>
                <button onClick={() => setActiveApptChat(null)} style={{ border: 'none', background: 'none', cursor: 'pointer' }}><X size={16} /></button>
              </div>

              <div style={{ flex: 1, padding: '16px', overflowY: 'auto', backgroundColor: '#F8FAFC', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {chatMessages.length === 0 ? (
                  <p style={{ textAlign: 'center', color: '#94A3B8', fontSize: '12px', marginTop: '24px' }}>No messages exchanged yet.</p>
                ) : (
                  chatMessages.map(m => (
                    <div key={m.id} style={{
                      maxWidth: '70%',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      fontSize: '13px',
                      alignSelf: m.senderId === user._id ? 'flex-end' : 'flex-start',
                      backgroundColor: m.senderId === user._id ? 'var(--color-primary)' : '#FFFFFF',
                      color: m.senderId === user._id ? '#FFFFFF' : '#1E293B',
                      border: m.senderId === user._id ? 'none' : '1px solid #E2E8F0'
                    }}>
                      <p style={{ margin: 0 }}>{m.message}</p>
                      <small style={{ display: 'block', fontSize: '10px', textAlign: 'right', marginTop: '4px', opacity: 0.8 }}>
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </small>
                    </div>
                  ))
                )}
              </div>

              <div style={{ padding: '16px', borderTop: '1px solid #F1F5F9', display: 'flex', gap: '12px' }}>
                <input 
                  type="text" 
                  value={newMessage} 
                  onChange={(e) => setNewMessage(e.target.value)} 
                  placeholder="Type a message..." 
                  style={{ flex: 1, padding: '10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', outline: 'none' }}
                />
                <button onClick={handleSendMessage} style={{ padding: '10px 20px', backgroundColor: 'var(--color-primary)', color: '#FFFFFF', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}>
                  Send
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
