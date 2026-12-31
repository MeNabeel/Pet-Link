import API_URL from '@/config';
import React, { useState, useEffect } from 'react';
import { Search, MapPin, Star, Truck, ArrowRight, Building2, RefreshCw, AlertCircle, PawPrint, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import ShelteredPetTracker from '../components/ShelteredPetTracker';
import './Marketplace.css';

const ACTIVE_STAY_STATUSES = ['Pending', 'Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In'];

export default function ShelterServices({ user, onViewDetails, onOpenChat, initialTab = 'explore' }) {
  const [activeMode, setActiveMode] = useState(initialTab); // 'explore' | 'my-stays'
  const [activeStaysCount, setActiveStaysCount] = useState(0);
  const [shelters, setShelters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState('');
  const [pickupFilter, setPickupFilter] = useState(false);
  const [maxPrice, setMaxPrice] = useState(10000);

  useEffect(() => {
    setActiveMode(initialTab);
  }, [initialTab]);

  // Fetch user's active sheltered pets count for badge
  useEffect(() => {
    const uid = user?._id || user?.id;
    if (!uid) return;
    fetch(`${API_URL}/api/shelter/user/bookings`, {
      headers: {
        'x-requester-id': uid,
        'Authorization': `Bearer ${user?.token || localStorage.getItem('token') || ''}`
      }
    })
      .then(r => (r.ok ? r.json() : []))
      .then(list => {
        if (Array.isArray(list)) {
          setActiveStaysCount(list.filter(b => ACTIVE_STAY_STATUSES.includes(b.status)).length);
        }
      })
      .catch(() => {});
  }, [user?._id, user?.id]);

  const fetchShelters = async () => {
    try {
      setLoading(true);
      setError(null);
      let url = `${API_URL}/api/shelter/public/list?`;
      if (cityFilter) url += `city=${encodeURIComponent(cityFilter)}&`;
      if (speciesFilter) url += `species=${encodeURIComponent(speciesFilter)}&`;
      if (pickupFilter) url += `pickup=true&`;

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        
        let list = Array.isArray(data) ? data : (data.shelters || []);
        let filtered = list;
        
        if (searchTerm) {
          const term = searchTerm.toLowerCase();
          filtered = filtered.filter(s => 
            (s.name && s.name.toLowerCase().includes(term)) || 
            (s.city && s.city.toLowerCase().includes(term)) ||
            (s.address && s.address.toLowerCase().includes(term))
          );
        }
        
        filtered = filtered.filter(s => (s.dailyRate || 0) <= maxPrice);

        setShelters(filtered);
      } else {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.message || 'Unable to load shelter boarding services at this time.');
      }
    } catch (err) {
      console.error('Error fetching discovery shelters:', err);
      setError('Network or server connection error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShelters();
  }, [searchTerm, cityFilter, speciesFilter, pickupFilter, maxPrice]);

  return (
    <div className="marketplace-container">
      {/* Unified Top Card with Mode Tabs & Embedded Search/Filters */}
      <div
        className="market-hero-banner"
        style={{
          background: 'linear-gradient(135deg, #FFFFFF 0%, #F0F7FF 100%)',
          border: '1px solid #DBEAFE',
          boxShadow: '0 4px 16px rgba(0, 102, 204, 0.06)',
          borderRadius: '16px',
          padding: '16px 20px',
          color: '#0F172A',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', color: '#0066CC', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {activeMode === 'my-stays' ? <PawPrint size={19} /> : <Building2 size={19} />}
            </div>
            <div>
              <h2 className="market-hero-title" style={{ fontSize: 'clamp(17px, 1.65vw, 20px)', fontWeight: '800', margin: 0, color: '#0F172A', lineHeight: 1.2 }}>
                {activeMode === 'my-stays' ? 'My Sheltered Pets & Live Care Tracker' : 'Find Temporary Care For Your Pets'}
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B', fontWeight: 500 }}>
                {activeMode === 'my-stays'
                  ? 'Monitor daily meals, care updates, and home pickup status in real time'
                  : 'Verified pet boarding shelters across Pakistan with live availability'}
              </p>
            </div>
          </div>

          <div className="shelter-mode-tabs" role="tablist" aria-label="Shelter views">
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'explore'}
              className={`shelter-mode-tab ${activeMode === 'explore' ? 'active' : ''}`}
              onClick={() => setActiveMode('explore')}
            >
              <Building2 size={14} />
              <span>Explore Shelters</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'my-stays'}
              className={`shelter-mode-tab ${activeMode === 'my-stays' ? 'active' : ''}`}
              onClick={() => setActiveMode('my-stays')}
            >
              <PawPrint size={14} />
              <span>My Sheltered Pets</span>
              {activeStaysCount > 0 && (
                <span className="shelter-mode-badge">{activeStaysCount}</span>
              )}
            </button>
          </div>
        </div>

        {/* Embedded Horizontal Filter Toolbar (only in Explore Shelters mode) */}
        {activeMode === 'explore' && (
        <div className="shelter-filter-toolbar" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', width: '100%', paddingTop: '12px', borderTop: '1px solid #E2E8F0' }}>
          {/* Search */}
          <div className="market-search-box" style={{ flex: '1 1 220px', minWidth: '180px', position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
            <input 
              type="text" 
              value={searchTerm} 
              onChange={(e) => setSearchTerm(e.target.value)} 
              placeholder="Search by shelter name or location..." 
              style={{ width: '100%', padding: '9px 14px 9px 36px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px', outline: 'none', backgroundColor: '#FFFFFF', color: '#0F172A' }}
            />
          </div>

          {/* City Filter */}
          <select 
            value={cityFilter} 
            onChange={(e) => setCityFilter(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '12.5px', fontWeight: '600', backgroundColor: '#FFFFFF', color: '#0F172A', outline: 'none', cursor: 'pointer' }}
          >
            <option value="">All Cities</option>
            <option value="Lahore">Lahore</option>
            <option value="Karachi">Karachi</option>
            <option value="Islamabad">Islamabad</option>
            <option value="Faisalabad">Faisalabad</option>
            <option value="Rawalpindi">Rawalpindi</option>
            <option value="Multan">Multan</option>
          </select>

          {/* Species Filter */}
          <select 
            value={speciesFilter} 
            onChange={(e) => setSpeciesFilter(e.target.value)}
            style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '12.5px', fontWeight: '600', backgroundColor: '#FFFFFF', color: '#0F172A', outline: 'none', cursor: 'pointer' }}
          >
            <option value="">All Animals</option>
            <option value="Dog">Dogs</option>
            <option value="Cat">Cats</option>
            <option value="Bird">Birds</option>
            <option value="Rabbit">Rabbits</option>
          </select>

          {/* Pickup checkbox */}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '600', color: '#0F172A', userSelect: 'none', padding: '8px 12px', backgroundColor: pickupFilter ? '#EFF6FF' : '#FFFFFF', border: pickupFilter ? '1px solid #93C5FD' : '1px solid #CBD5E1', borderRadius: '10px' }}>
            <input 
              type="checkbox" 
              checked={pickupFilter} 
              onChange={(e) => setPickupFilter(e.target.checked)} 
              style={{ width: '15px', height: '15px', accentColor: '#0066CC', cursor: 'pointer' }}
            />
            <span>Pickup Available</span>
          </label>

          {/* Price filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#334155', backgroundColor: '#FFFFFF', padding: '8px 12px', border: '1px solid #CBD5E1', borderRadius: '10px' }}>
            <span style={{ fontWeight: '600' }}>Max Price:</span>
            <input 
              type="range" 
              min="500" 
              max="10000" 
              step="100" 
              value={maxPrice} 
              onChange={(e) => setMaxPrice(parseInt(e.target.value, 10))} 
              style={{ width: '92px', accentColor: '#0066CC', cursor: 'pointer' }}
            />
            <strong style={{ color: '#0066CC', fontWeight: '800', whiteSpace: 'nowrap' }}>{maxPrice} PKR</strong>
          </div>
        </div>
        )}
      </div>

      {/* Main Content Area: Either My Sheltered Pets Tracker or Shelter Discovery List */}
      {activeMode === 'my-stays' ? (
        <ShelteredPetTracker
          user={user}
          onBrowseShelters={() => setActiveMode('explore')}
          onOpenChat={onOpenChat}
          onBookingsCountChange={setActiveStaysCount}
          onReviewSubmitted={fetchShelters}
        />
      ) : (
      <div className="shelter-results-scroll">
      {error ? (
        <div className="market-empty-box" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '48px', color: '#94A3B8', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: '16px' }}>
          <AlertCircle size={44} color="#EF4444" />
          <p style={{ marginTop: '16px', fontSize: '16px', fontWeight: '700', color: '#991B1B' }}>Unable to load shelters</p>
          <p style={{ marginTop: '4px', fontSize: '14px', color: '#7F1D1D' }}>{error}</p>
          <button 
            onClick={fetchShelters}
            style={{ marginTop: '16px', padding: '10px 20px', backgroundColor: '#EF4444', color: '#FFFFFF', border: 'none', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <RefreshCw size={16} />
            <span>Retry Loading</span>
          </button>
        </div>
      ) : loading ? (
        <div className="market-loading-box" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '64px' }}>
          <div className="spinner-loader" style={{ borderColor: 'var(--color-primary)' }}></div>
          <p style={{ marginTop: '16px', color: '#64748B', fontWeight: 600 }}>Discovering matching shelters in your city...</p>
        </div>
      ) : shelters.length === 0 ? (
        <div className="petlink-empty-state">
          <div className="petlink-empty-icon-badge">
            <Building2 size={26} />
          </div>
          <h4>No shelters match your filters</h4>
          <p>Try adjusting your search query, city, animal type, or maximum daily rate.</p>
          {(searchTerm || cityFilter || speciesFilter || pickupFilter || maxPrice < 10000) && (
            <button
              type="button"
              className="empty-reset-btn"
              onClick={() => {
                setSearchTerm('');
                setCityFilter('');
                setSpeciesFilter('');
                setPickupFilter(false);
                setMaxPrice(10000);
              }}
            >
              <RefreshCw size={14} />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      ) : (
        <div className="shelter-cards-list">
          {shelters.map(s => {
            const totalCapacity = Number(s.capacity) || 10;
            const spacesAvailable = Math.max(0, totalCapacity - (Number(s.occupiedSpaces) || 0));
            const reviewCount = Number(s.reviewCount) || 0;
            const avgRating = reviewCount > 0 ? Number(s.averageRating || s.rating || 0) : 0;
            const speciesList = Array.isArray(s.acceptedSpecies) ? s.acceptedSpecies.slice(0, 4) : [];

            return (
              <Card key={s.id} className="shelter-horizontal-card spt-shelter-card-v2">
                <div className="shelter-card-image-box">
                  <img 
                    src={s.logo || 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=320'} 
                    alt={s.name} 
                    className="shelter-card-image"
                  />
                  <Badge className="shelter-type-badge">{s.shelterTypes?.[0] || 'Boarding'}</Badge>
                </div>

                <div className="shelter-card-center">
                  <div className="shelter-card-title-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
                      <h3 className="shelter-name">{s.name}</h3>
                      <span className="spt-verified-chip">
                        <ShieldCheck size={11} />
                        <span>Verified</span>
                      </span>
                    </div>
                    <div className={`shelter-rating ${reviewCount === 0 ? 'is-new' : ''}`} title={reviewCount > 0 ? `Based on ${reviewCount} verified stay reviews` : 'New shelter — no reviews yet'}>
                      <Star size={13} fill={reviewCount > 0 ? '#F59E0B' : 'none'} color="#F59E0B" />
                      {reviewCount > 0 ? (
                        <span>
                          {avgRating.toFixed(1)} <small style={{ fontWeight: 600, opacity: 0.75 }}>({reviewCount})</small>
                        </span>
                      ) : (
                        <span>New</span>
                      )}
                    </div>
                  </div>

                  <div className="shelter-location">
                    <MapPin size={13} color="#0066CC" />
                    <span>{s.address || 'Location'}, {s.city || 'Pakistan'}</span>
                  </div>

                  {s.description && (
                    <p className="spt-shelter-snippet">{s.description}</p>
                  )}

                  <div className="shelter-meta-row">
                    <div className={`spt-capacity-pill ${spacesAvailable > 0 ? 'avail' : 'full'}`}>
                      <CheckCircle2 size={12} />
                      <span>{spacesAvailable > 0 ? `${spacesAvailable} / ${totalCapacity} Spaces Open` : 'Fully Booked'}</span>
                    </div>

                    {s.providesPickup && (
                      <div className="pickup-badge">
                        <Truck size={12} />
                        <span>Home Pickup</span>
                      </div>
                    )}

                    {speciesList.map((sp) => (
                      <span key={sp} className="spt-species-chip">{sp}</span>
                    ))}
                  </div>
                </div>

                <div className="shelter-card-right">
                  <div className="shelter-pricing">
                    <span className="price-label">STARTING RATE</span>
                    <strong className="price-val">
                      {Number(s.dailyRate || 0).toLocaleString()} <small style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>PKR/day</small>
                    </strong>
                  </div>

                  <button 
                    className="dash-btn-primary spt-view-shelter-btn"
                    onClick={() => onViewDetails(s.id)}
                  >
                    <span>View Shelter</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      </div>
      )}
    </div>
  );
}
