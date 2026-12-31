import API_URL from '@/config';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  MapPin,
  Clock,
  ShieldAlert,
  Heart,
  AlertCircle,
  Filter,
  RefreshCw,
  Phone,
  Globe,
  Navigation,
  Map as MapIcon,
  LayoutGrid,
  ExternalLink,
  Stethoscope
} from 'lucide-react';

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

// Dynamically load Leaflet CSS & JS from CDN once (zero extra npm dependencies)
let leafletLoadPromise = null;
const loadLeaflet = () => {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = new Promise((resolve, reject) => {
    if (!document.getElementById('petlink-leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'petlink-leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById('petlink-leaflet-js');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.L));
      existingScript.addEventListener('error', () => reject(new Error('Leaflet failed to load')));
      return;
    }

    const script = document.createElement('script');
    script.id = 'petlink-leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => {
      if (window.L) resolve(window.L);
      else reject(new Error('Leaflet global missing'));
    };
    script.onerror = () => reject(new Error('Failed to load Leaflet map engine'));
    document.head.appendChild(script);
  });

  return leafletLoadPromise;
};

const escapeHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getClinicInitials = (name) => {
  const words = String(name || 'VC')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'VC';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
};

const buildDirectionsUrl = (clinic) => {
  const name = String(clinic?.name || '').trim();
  const addr = String(clinic?.formattedAddress || '').trim();
  const hasRealAddress =
    addr &&
    !/^(address not available|address available on map|local area, pakistan)$/i.test(addr);

  // Prefer clinic name + real address so Google Maps routes to the verified clinic entrance
  // instead of an approximate OSM/TomTom road coordinate
  if (name && hasRealAddress) {
    const query = /pakistan/i.test(addr) ? `${name}, ${addr}` : `${name}, ${addr}, Pakistan`;
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
  }

  if (clinic?.latitude !== null && clinic?.latitude !== undefined && clinic?.longitude !== null && clinic?.longitude !== undefined) {
    return `https://www.google.com/maps/dir/?api=1&destination=${clinic.latitude},${clinic.longitude}`;
  }

  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${name} ${addr} Pakistan`.trim())}`;
};

const buildGoogleReviewsUrl = (clinic) => {
  const query = `${clinic?.name || 'Veterinary Clinic'} ${clinic?.formattedAddress || ''}`.trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
};

const buildRedPinHtml = (isActive = false) => `
  <div class="vet-red-pin ${isActive ? 'active' : ''}">
    <svg viewBox="0 0 28 36" width="28" height="36" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 1C6.82 1 1 6.82 1 14c0 9.4 13 21 13 21s13-11.6 13-21C27 6.82 21.18 1 14 1z" fill="#DC2626" stroke="#FFFFFF" stroke-width="2"/>
      <circle cx="14" cy="13.5" r="4.8" fill="#FFFFFF"/>
    </svg>
  </div>
`;

export default function ClinicsServices({ user }) {
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'map'
  const [rawClinics, setRawClinics] = useState([]);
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
  const [exactLocationFilter, setExactLocationFilter] = useState('');
  const [customCityInput, setCustomCityInput] = useState('');
  const [emergencyFilter, setEmergencyFilter] = useState(false);
  const [distanceLimit, setDistanceLimit] = useState(25);

  // Interactive Map state
  const [leafletReady, setLeafletReady] = useState(Boolean(typeof window !== 'undefined' && window.L));
  const [mapLoadError, setMapLoadError] = useState(false);
  const [activeMapClinic, setActiveMapClinic] = useState(null);

  const fetchSeqRef = useRef(0);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const activePinIdRef = useRef(null);

  const requestLocation = (clearCity = false) => {
    if (clearCity) {
      setCityFilter('');
      setExactLocationFilter('');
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

  // Load Leaflet when switching to Map View
  useEffect(() => {
    if (viewMode !== 'map' || leafletReady) return;
    let cancelled = false;
    loadLeaflet()
      .then(() => {
        if (!cancelled) {
          setLeafletReady(true);
          setMapLoadError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setMapLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, leafletReady]);

  // Fetch live clinics from backend
  const fetchClinics = async () => {
    const reqId = ++fetchSeqRef.current;
    try {
      setLoading(true);
      setErrorMsg('');
      const params = new URLSearchParams();
      params.set('distanceLimit', String(distanceLimit));
      if (latitude && longitude) {
        params.set('lat', String(latitude));
        params.set('lng', String(longitude));
      }
      if (cityFilter) {
        params.set('city', cityFilter);
      }
      if (exactLocationFilter) {
        params.set('location', exactLocationFilter);
      }
      if (emergencyFilter) {
        params.set('providesEmergency', 'true');
      }

      const res = await fetch(`${API_URL}/api/clinics/nearby?${params.toString()}`);
      if (reqId !== fetchSeqRef.current) return;

      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setRawClinics(list);
        if (list.length > 0) {
          setActiveMapClinic((prev) =>
            prev && list.some((c) => c.googlePlaceId === prev.googlePlaceId) ? prev : list[0]
          );
        } else {
          setActiveMapClinic(null);
        }
      } else {
        setErrorMsg('Unable to reach live vet discovery service. Please try refreshing.');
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

  // Fetch saved clinics wishlist
  const fetchWishlist = async () => {
    if (!user || !user._id) return;
    try {
      const res = await fetch(`${API_URL}/api/clinics/wishlist`, {
        headers: { 'x-requester-id': user._id }
      });
      if (res.ok) {
        const data = await res.json();
        setWishlistIds(Array.isArray(data) ? data.map((c) => c.googlePlaceId) : []);
      }
    } catch (err) {
      console.log(err);
    }
  };

  useEffect(() => {
    fetchClinics();
  }, [latitude, longitude, cityFilter, exactLocationFilter, emergencyFilter, distanceLimit]);

  useEffect(() => {
    fetchWishlist();
  }, [user?._id]);

  // Instant client-side search filtering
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

  const mappableClinics = useMemo(
    () =>
      clinics.filter(
        (c) =>
          c.latitude !== null &&
          c.latitude !== undefined &&
          c.longitude !== null &&
          c.longitude !== undefined &&
          !isNaN(parseFloat(c.latitude)) &&
          !isNaN(parseFloat(c.longitude))
      ),
    [clinics]
  );

  // Initialize & update Leaflet interactive map with Red Pins + Hover Detail Tooltips
  useEffect(() => {
    if (viewMode !== 'map' || !leafletReady || !window.L || !mapContainerRef.current) {
      return undefined;
    }

    const L = window.L;
    if (!mapInstanceRef.current) {
      const defaultCenter =
        latitude && longitude
          ? [parseFloat(latitude), parseFloat(longitude)]
          : [31.5204, 74.3587];

      const map = L.map(mapContainerRef.current, {
        center: defaultCenter,
        zoom: 12,
        zoomControl: true
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
      }).addTo(map);

      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    layer.clearLayers();

    const boundsPoints = [];

    // User's live GPS blue dot
    if (latitude && longitude && !cityFilter) {
      const userPos = [parseFloat(latitude), parseFloat(longitude)];
      const userIcon = L.divIcon({
        className: 'vet-red-pin-wrapper',
        html: '<div class="vet-user-gps-dot"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });
      L.marker(userPos, { icon: userIcon, interactive: true })
        .bindTooltip('<strong>Your Live Location</strong>', {
          direction: 'top',
          offset: [0, -10],
          className: 'vet-map-tooltip'
        })
        .addTo(layer);
      boundsPoints.push(userPos);
    }

    // Add a RED PIN for every veterinary clinic
    mappableClinics.forEach((clinic) => {
      const latNum = parseFloat(clinic.latitude);
      const lngNum = parseFloat(clinic.longitude);
      const pos = [latNum, lngNum];
      boundsPoints.push(pos);

      const isSelected = activePinIdRef.current === clinic.googlePlaceId;
      const redPinIcon = L.divIcon({
        className: 'vet-red-pin-wrapper',
        html: buildRedPinHtml(isSelected),
        iconSize: [28, 36],
        iconAnchor: [14, 36]
      });

      const distText =
        clinic.distance !== null && clinic.distance !== undefined
          ? `${parseFloat(clinic.distance).toFixed(1)} km away`
          : '';
      const tooltipHtml = `
        <div style="line-height:1.35;">
          <div style="font-weight:800;font-size:12.5px;margin-bottom:2px;">${escapeHtml(clinic.name)}</div>
          <div style="font-size:11px;color:#CBD5E1;">${escapeHtml(clinic.formattedAddress)}</div>
          ${distText ? `<div style="font-size:11px;color:#60A5FA;font-weight:700;margin-top:3px;">${escapeHtml(distText)}</div>` : ''}
          ${clinic.phone ? `<div style="font-size:11px;color:#E2E8F0;margin-top:2px;">${escapeHtml(clinic.phone)}</div>` : ''}
        </div>
      `;

      const marker = L.marker(pos, { icon: redPinIcon })
        .bindTooltip(tooltipHtml, {
          direction: 'top',
          offset: [0, -34],
          className: 'vet-map-tooltip',
          opacity: 1
        })
        .addTo(layer);

      // Hovering cursor over red pin immediately previews clinic details
      marker.on('mouseover', () => {
        activePinIdRef.current = clinic.googlePlaceId;
        setActiveMapClinic(clinic);
      });

      // Clicking red pin centers and locks clinic details for Directions / Google Reviews
      marker.on('click', () => {
        activePinIdRef.current = clinic.googlePlaceId;
        setActiveMapClinic(clinic);
        map.panTo(pos, { animate: true });
      });
    });

    if (activePinIdRef.current) {
      const focused = mappableClinics.find((c) => c.googlePlaceId === activePinIdRef.current);
      if (focused) {
        map.setView([parseFloat(focused.latitude), parseFloat(focused.longitude)], 14, { animate: true });
      } else if (boundsPoints.length > 0) {
        map.fitBounds(boundsPoints, { padding: [44, 44], maxZoom: 14 });
      }
    } else if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [44, 44], maxZoom: 14 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14);
    }

    setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 80);

    return undefined;
  }, [viewMode, leafletReady, mappableClinics, latitude, longitude, cityFilter]);

  // Clean up Leaflet instance when leaving Map View or unmounting
  useEffect(() => {
    if (viewMode !== 'map' && mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    }
  }, [viewMode]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, []);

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
          setWishlistIds((prev) => (prev.includes(googlePlaceId) ? prev : [...prev, googlePlaceId]));
        } else {
          setWishlistIds((prev) => prev.filter((id) => id !== googlePlaceId));
        }
      }
    } catch (err) {
      console.log(err);
    }
  };

  const handleResetFilters = () => {
    setCityFilter('');
    setExactLocationFilter('');
    setCustomCityInput('');
    setEmergencyFilter(false);
    setDistanceLimit(25);
    setSearchTerm('');
    activePinIdRef.current = null;
  };

  const handleApplyCustomCity = (e) => {
    e.preventDefault();
    const typed = customCityInput.trim();
    if (typed) {
      activePinIdRef.current = null;
      setExactLocationFilter(typed);
    }
  };

  const handleFocusOnMap = (clinic) => {
    activePinIdRef.current = clinic.googlePlaceId;
    setActiveMapClinic(clinic);
    setViewMode('map');
  };

  const locationSummary = exactLocationFilter
    ? `near ${exactLocationFilter}${cityFilter && !exactLocationFilter.toLowerCase().includes(cityFilter.toLowerCase()) ? `, ${cityFilter}` : ''}`
    : cityFilter
      ? `in ${cityFilter}`
      : locPermission === 'granted'
        ? `within ${distanceLimit} km of your GPS`
        : 'in Lahore';

  return (
    <div className="vet-finder-shell">
      {/* Clean Single-Row Top Toolbar: Search Bar (Left) + Refresh / GPS / Cards & Map Switch (Right) */}
      <div className="vet-finder-header">
        <div className="vet-header-search-wrap">
          <Search size={16} className="vet-header-search-icon" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search clinics by name, road, or phone number..."
            className="vet-header-search-input"
          />
        </div>

        <div className="vet-header-controls">
          <button
            type="button"
            className="vet-gps-btn"
            onClick={fetchClinics}
            disabled={loading}
            title="Refresh live clinics"
          >
            <RefreshCw size={14} className={loading ? 'spinner-loader' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className={`vet-gps-btn ${locPermission === 'granted' && !cityFilter && !exactLocationFilter ? 'active' : ''}`}
            onClick={() => {
              activePinIdRef.current = null;
              requestLocation(true);
            }}
          >
            <Navigation size={14} />
            <span>{locPermission === 'granted' && !cityFilter && !exactLocationFilter ? 'Live GPS Active' : 'Use My GPS'}</span>
          </button>

          {/* Two Discovery Views: Cards View & Interactive Map View */}
          <div className="vet-mode-switch" role="tablist" aria-label="Vet Discovery View Mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'cards'}
              className={`vet-mode-btn ${viewMode === 'cards' ? 'active' : ''}`}
              onClick={() => setViewMode('cards')}
            >
              <LayoutGrid size={14} />
              <span>Cards View</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'map'}
              className={`vet-mode-btn ${viewMode === 'map' ? 'active' : ''}`}
              onClick={() => setViewMode('map')}
            >
              <MapIcon size={14} />
              <span>Map View</span>
            </button>
          </div>
        </div>
      </div>

      {/* Geolocation permission notice */}
      {locPermission === 'denied' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 14px', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '10px', flexShrink: 0, flexWrap: 'wrap' }}>
          <AlertCircle size={16} color="#D97706" />
          <span style={{ flex: 1, minWidth: '180px', fontSize: '12px', color: '#92400E', fontWeight: 500 }}>
            Location access is off — showing clinics in {cityFilter || 'Lahore'}. Choose any city or enable GPS.
          </span>
          <button
            type="button"
            onClick={() => requestLocation(true)}
            style={{ padding: '5px 10px', backgroundColor: '#FFFFFF', border: '1px solid #D97706', borderRadius: '6px', fontSize: '11px', fontWeight: 700, color: '#B45309', cursor: 'pointer' }}
          >
            Allow GPS
          </button>
        </div>
      )}

      {/* Main Split Workspace: Filters Sidebar + Cards / Red-Pin Map Stage */}
      <div className="clinics-work-layout">
        {/* Filters Sidebar */}
        <aside className="clinics-filter-sidebar">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid #F1F5F9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Filter size={15} color="#0066CC" />
              <h3 style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A', margin: 0 }}>Filter Vets</h3>
            </div>
            {(cityFilter || exactLocationFilter || emergencyFilter || searchTerm) && (
              <button
                type="button"
                onClick={handleResetFilters}
                style={{ border: 'none', background: 'none', color: '#0066CC', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                Reset
              </button>
            )}
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
              City
            </label>
            <select
              value={PAKISTAN_CITIES.includes(cityFilter) ? cityFilter : ''}
              onChange={(e) => {
                activePinIdRef.current = null;
                setCityFilter(e.target.value);
              }}
              style={{ width: '100%', padding: '9px 10px', borderRadius: '9px', border: '1px solid #CBD5E1', fontSize: '12.5px', fontWeight: 600, color: '#0F172A', backgroundColor: '#F8FAFC', outline: 'none' }}
            >
              <option value="">{locPermission === 'granted' ? 'Near My Live GPS' : 'Default (Lahore)'}</option>
              {PAKISTAN_CITIES.map((cityName) => (
                <option key={cityName} value={cityName}>
                  {cityName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
              Exact Location / Area
            </label>
            <form onSubmit={handleApplyCustomCity} style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                value={customCityInput}
                onChange={(e) => setCustomCityInput(e.target.value)}
                placeholder="e.g. Johar Town, DHA Phase 5, F-7..."
                style={{ flex: 1, minWidth: 0, padding: '8px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12px', outline: 'none' }}
              />
              <button
                type="submit"
                style={{ padding: '8px 11px', borderRadius: '8px', border: 'none', backgroundColor: '#0066CC', color: '#FFFFFF', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}
              >
                Find
              </button>
            </form>
            {exactLocationFilter && (
              <div style={{ marginTop: '6px', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 9px', borderRadius: '999px', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', color: '#0066CC', fontSize: '11px', fontWeight: 700 }}>
                <MapPin size={11} />
                <span>Near: {exactLocationFilter}</span>
                <button
                  type="button"
                  onClick={() => {
                    setExactLocationFilter('');
                    setCustomCityInput('');
                  }}
                  style={{ border: 'none', background: 'none', color: '#0066CC', cursor: 'pointer', fontWeight: 800, padding: 0, lineHeight: 1 }}
                  aria-label="Clear exact location"
                >
                  ×
                </button>
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ fontSize: '11.5px', fontWeight: 700, color: '#475569' }}>Search Radius</label>
              <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#0066CC' }}>{distanceLimit} km</span>
            </div>
            <input
              type="range"
              min="5"
              max="35"
              step="5"
              value={distanceLimit}
              onChange={(e) => setDistanceLimit(parseInt(e.target.value, 10))}
              style={{ width: '100%', accentColor: '#0066CC', cursor: 'pointer' }}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12.5px', color: '#1E293B', fontWeight: 600, padding: '8px 10px', borderRadius: '9px', backgroundColor: emergencyFilter ? '#FEF2F2' : '#F8FAFC', border: emergencyFilter ? '1px solid #FECACA' : '1px solid #E2E8F0' }}>
            <input
              type="checkbox"
              checked={emergencyFilter}
              onChange={(e) => setEmergencyFilter(e.target.checked)}
              style={{ width: '15px', height: '15px', accentColor: '#DC2626' }}
            />
            <span>24/7 Emergency Care</span>
          </label>

          <div style={{ marginTop: 'auto', padding: '10px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '11px', color: '#64748B', lineHeight: 1.45 }}>
            <strong style={{ color: '#0F172A', display: 'block', marginBottom: '2px' }}>Tip</strong>
            Switch to <strong>Map View</strong> to see every clinic marked with a red pin. Hover any pin for quick details or click for Google directions &amp; reviews.
          </div>
        </aside>

        {/* Results Pane (Cards Grid OR Red-Pin Interactive Map) */}
        <div className="clinics-results-pane">
          {errorMsg && (
            <div style={{ padding: '10px 14px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', color: '#991B1B', fontSize: '12.5px', flexShrink: 0 }}>
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="vet-pin-loader-stage" role="status" aria-live="polite">
              <div className="vet-pin-loader-visual">
                <svg className="vet-pin-loader-svg" viewBox="0 0 36 46" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <path
                    className="vet-pin-loader-path"
                    d="M18 1C8.6 1 1 8.6 1 18c0 12.2 17 26.5 17 26.5S35 30.2 35 18C35 8.6 27.4 1 18 1z"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <circle cx="18" cy="17.5" r="6" fill="#FFFFFF" />
                </svg>
                <div className="vet-pin-loader-shadow" />
                <div className="vet-pin-loader-ripple" />
              </div>
              <p className="vet-pin-loader-title">Locating nearby veterinary clinics...</p>
              <p className="vet-pin-loader-sub">Scanning live clinics {locationSummary}</p>
              <div className="vet-pin-skeleton-row" aria-hidden="true">
                <div className="vet-pin-skeleton-card" />
                <div className="vet-pin-skeleton-card" />
                <div className="vet-pin-skeleton-card" />
              </div>
            </div>
          ) : clinics.length === 0 ? (
            <div className="petlink-empty-state">
              <div className="petlink-empty-icon-badge">
                <Stethoscope size={26} />
              </div>
              <h4>No veterinary clinics found</h4>
              <p>No clinics match your current filter settings {locationSummary}. Try searching that area directly or resetting filters.</p>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {searchTerm.trim() && (
                  <button
                    type="button"
                    className="empty-reset-btn"
                    style={{ backgroundColor: '#0066CC', color: '#FFFFFF', borderColor: '#0066CC' }}
                    onClick={() => {
                      const areaQuery = searchTerm.trim();
                      activePinIdRef.current = null;
                      setExactLocationFilter(areaQuery);
                      setCustomCityInput(areaQuery);
                      setSearchTerm('');
                    }}
                  >
                    <MapPin size={14} />
                    <span>Search Vets Near &ldquo;{searchTerm.trim()}&rdquo;</span>
                  </button>
                )}
                <button
                  type="button"
                  className="empty-reset-btn"
                  onClick={handleResetFilters}
                >
                  <RefreshCw size={14} />
                  <span>Reset Filters</span>
                </button>
              </div>
            </div>
          ) : viewMode === 'cards' ? (
            /* VIEW 1: CLEAN TYPOGRAPHIC VET CARDS (NO AI / STOCK PHOTOS) */
            <div className="clinics-cards-scroll">
              <div className="clinics-results-grid">
                {clinics.map((c) => {
                  const saved = wishlistIds.includes(c.googlePlaceId);
                  const directionsUrl = buildDirectionsUrl(c);
                  const googleReviewsUrl = buildGoogleReviewsUrl(c);
                  const hasCoords =
                    c.latitude !== null &&
                    c.latitude !== undefined &&
                    c.longitude !== null &&
                    c.longitude !== undefined;

                  return (
                    <div key={c.googlePlaceId} className="vet-clinic-card">
                      {/* Header: Monogram + Clinic Name + Save Button (Zero AI Images) */}
                      <div className="vet-card-top">
                        <div className={`vet-monogram ${c.providesEmergency ? 'emergency' : c.connected ? 'connected' : ''}`}>
                          {getClinicInitials(c.name)}
                        </div>
                        <div className="vet-card-title-wrap">
                          <h3 className="vet-card-name" title={c.name}>{c.name}</h3>
                          <div className="vet-card-badges">
                            {c.distance !== null && c.distance !== undefined && (
                              <span className="vet-chip distance">
                                {parseFloat(c.distance).toFixed(1)} km away
                              </span>
                            )}
                            {c.connected && (
                              <span className="vet-chip partner">PetLink Verified</span>
                            )}
                            {c.providesEmergency && (
                              <span className="vet-chip emergency">
                                <ShieldAlert size={11} />
                                24/7 Emergency
                              </span>
                            )}
                            {c.openNow === true && !c.providesEmergency && (
                              <span className="vet-chip open">Open Now</span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleToggleWishlist(c.googlePlaceId, e)}
                          title={saved ? 'Remove from saved clinics' : 'Save clinic'}
                          style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #E2E8F0', backgroundColor: saved ? '#FEF2F2' : '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                        >
                          <Heart size={15} fill={saved ? '#EF4444' : 'none'} color={saved ? '#EF4444' : '#64748B'} />
                        </button>
                      </div>

                      {/* Real Address, Phone, Hours, Website */}
                      <div className="vet-card-meta">
                        <div className="vet-meta-row">
                          <MapPin size={14} />
                          <span>{c.formattedAddress}</span>
                        </div>
                        {c.phone && (
                          <div className="vet-meta-row">
                            <Phone size={14} />
                            <a
                              href={`tel:${c.phone}`}
                              style={{ color: '#0F172A', fontWeight: 600, textDecoration: 'none' }}
                            >
                              {c.phone}
                            </a>
                          </div>
                        )}
                        {Array.isArray(c.weekdayDescriptions) && c.weekdayDescriptions.length > 0 && (
                          <div className="vet-meta-row">
                            <Clock size={14} />
                            <span>{c.weekdayDescriptions[0]}</span>
                          </div>
                        )}
                        {c.website && (
                          <div className="vet-meta-row">
                            <Globe size={14} />
                            <a
                              href={c.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#0066CC', fontWeight: 600, textDecoration: 'none', wordBreak: 'break-all' }}
                            >
                              Visit Website
                            </a>
                          </div>
                        )}
                      </div>

                      {/* Actions: Get Directions (Map) + Google Reviews & Details + Red Pin Jump */}
                      <div className="vet-card-actions">
                        <a
                          href={directionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vet-btn-directions"
                        >
                          <Navigation size={13} />
                          <span>Get Directions</span>
                        </a>

                        <a
                          href={googleReviewsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vet-btn-reviews"
                        >
                          <span>Google Reviews</span>
                          <ExternalLink size={12} />
                        </a>

                        {hasCoords && (
                          <button
                            type="button"
                            className="vet-btn-pin"
                            onClick={() => handleFocusOnMap(c)}
                            title="View red pin on interactive map"
                          >
                            <MapPin size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* VIEW 2: INTERACTIVE RED-PIN MAP VIEW (HOVER RED PIN TO SEE DETAILS) */
            <div className="vet-map-stage">
              <div className="vet-map-hint-bar">
                <MapPin size={13} color="#EF4444" />
                <span>Hover any red pin to preview vet details • Click to lock</span>
              </div>

              {mapLoadError ? (
                <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center', backgroundColor: '#F8FAFC' }}>
                  <AlertCircle size={32} color="#DC2626" />
                  <p style={{ marginTop: '10px', fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                    Interactive map tiles could not load
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    style={{ marginTop: '10px', padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#0066CC', color: '#FFFFFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Back to Cards View
                  </button>
                </div>
              ) : !leafletReady ? (
                <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFC' }}>
                  <RefreshCw size={26} className="spinner-loader" style={{ color: '#0066CC' }} />
                  <p style={{ marginTop: '10px', fontSize: '12.5px', color: '#64748B', fontWeight: 600 }}>
                    Loading interactive vet map...
                  </p>
                </div>
              ) : (
                <div ref={mapContainerRef} className="vet-leaflet-canvas" />
              )}

              {/* Floating Detail Card for Hovered / Selected Red Pin */}
              {activeMapClinic && (
                <div className="vet-map-floating-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <div className={`vet-monogram ${activeMapClinic.providesEmergency ? 'emergency' : activeMapClinic.connected ? 'connected' : ''}`} style={{ width: '38px', height: '38px', fontSize: '12.5px' }}>
                        {getClinicInitials(activeMapClinic.name)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <h4 style={{ margin: 0, fontSize: '14.5px', fontWeight: 800, color: '#0F172A', lineHeight: 1.25 }}>
                          {activeMapClinic.name}
                        </h4>
                        <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748B', lineHeight: 1.3 }}>
                          {activeMapClinic.formattedAddress}
                        </p>
                      </div>
                    </div>

                    {activeMapClinic.distance !== null && activeMapClinic.distance !== undefined && (
                      <span className="vet-chip distance" style={{ flexShrink: 0 }}>
                        {parseFloat(activeMapClinic.distance).toFixed(1)} km
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {activeMapClinic.phone && (
                      <a
                        href={`tel:${activeMapClinic.phone}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 700, color: '#0F172A', backgroundColor: '#F1F5F9', padding: '6px 10px', borderRadius: '8px', textDecoration: 'none' }}
                      >
                        <Phone size={13} />
                        <span>{activeMapClinic.phone}</span>
                      </a>
                    )}
                    <a
                      href={buildDirectionsUrl(activeMapClinic)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vet-btn-directions"
                      style={{ height: '32px', flex: '0 1 auto', padding: '0 12px' }}
                    >
                      <Navigation size={13} />
                      <span>Get Directions</span>
                    </a>
                    <a
                      href={buildGoogleReviewsUrl(activeMapClinic)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vet-btn-reviews"
                      style={{ height: '32px', flex: '0 1 auto', padding: '0 12px' }}
                    >
                      <span>Google Reviews &amp; Details</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
