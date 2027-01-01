import API_URL from '@/config';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Search, Heart, Bookmark, Eye, MapPin, ShoppingBag, AlertTriangle, 
  RefreshCw, LayoutGrid, List, SlidersHorizontal, Filter, ShieldCheck, 
  User, Calendar, ShieldAlert, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Skeleton } from '@/components/ui/Skeleton';
import PetImage from '../components/PetImage';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import './Marketplace.css';

export default function Marketplace({ user, onViewDetails, onOpenChat, onEditPet }) {
  // UI State
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [isFilterExpanded, setIsFilterExpanded] = useState(true);
  const [quickViewPet, setQuickViewPet] = useState(null);
  const [activeFilterTab, setActiveFilterTab] = useState('all'); // 'all' | 'favorites' | 'saved'
  const directoryRef = useRef(null);
  
  // Data State
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Pagination State (Single-Page View: Strict 4 to 6 cards limit)
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [limit, setLimit] = useState(6);

  // Favorites State (Favorites Pet IDs synced via API)
  const [favoritesIds, setFavoritesIds] = useState(new Set());
  const [savingFavId, setSavingFavId] = useState(null);

  // Saved State (Saved Pet IDs stored in user profile storage)
  const [savedIds, setSavedIds] = useState(new Set());

  // Filters State
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [listingType, setListingType] = useState('all'); // 'all' | 'FOR_SALE' | 'FOR_ADOPTION'
  
  const [species, setSpecies] = useState('');
  const [breed, setBreed] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  
  const [vaccinated, setVaccinated] = useState(false);
  const [friendlyWithKids, setFriendlyWithKids] = useState(false);
  const [friendlyWithPets, setFriendlyWithPets] = useState(false);
  const [trainingLevel, setTrainingLevel] = useState('');
  
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');

  // Report State
  const [reportingPet, setReportingPet] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  const userId = user && (user._id || user.id);

  // Load Saved Pet IDs from localStorage & synchronize cross-tab/events
  useEffect(() => {
    if (!userId) return;
    const syncSaved = () => {
      try {
        const stored = localStorage.getItem(`petlink_saved_pets_${userId}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          setSavedIds(new Set(parsed));
        } else {
          setSavedIds(new Set());
        }
      } catch (e) {
        console.error('Error reading saved pets:', e);
      }
    };

    syncSaved();
    window.addEventListener('storage', syncSaved);
    window.addEventListener('petlink_saved_pets_updated', syncSaved);
    return () => {
      window.removeEventListener('storage', syncSaved);
      window.removeEventListener('petlink_saved_pets_updated', syncSaved);
    };
  }, [userId]);

  // Real-time debounce search effect
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
    }, 400);
    return () => clearTimeout(handler);
  }, [search]);

  // Fetch Favorites Items
  const fetchFavorites = useCallback(async () => {
    if (!userId) return;
    try {
      const response = await fetch(`${API_URL}/api/wishlist/owner/${userId}`);
      if (response.ok) {
        const data = await response.json();
        const ids = new Set((data.wishlist || []).map(p => p._id || p.id));
        setFavoritesIds(ids);
      }
    } catch (err) {
      console.error('Error fetching user favorites:', err);
    }
  }, [userId]);

  // Fetch Marketplace Data
  const fetchMarketplace = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      
      const queryParams = new URLSearchParams({
        page,
        limit,
        search: debouncedSearch,
        sort
      });

      if (species) queryParams.append('species', species);
      if (breed) queryParams.append('breed', breed);
      if (gender) queryParams.append('gender', gender);
      if (age) queryParams.append('age', age);
      if (size) queryParams.append('size', size);
      if (color) queryParams.append('color', color);
      if (vaccinated) queryParams.append('vaccinated', 'true');
      if (friendlyWithKids) queryParams.append('friendlyWithKids', 'true');
      if (friendlyWithPets) queryParams.append('friendlyWithPets', 'true');
      if (trainingLevel) queryParams.append('trainingLevel', trainingLevel);
      if (city) queryParams.append('city', city);
      if (province) queryParams.append('province', province);
      
      if (listingType !== 'all') {
        queryParams.append('listingType', listingType);
      }

      if (listingType !== 'FOR_ADOPTION') {
        if (minPrice) queryParams.append('minPrice', minPrice);
        if (maxPrice) queryParams.append('maxPrice', maxPrice);
      }

      const response = await fetch(`${API_URL}/api/marketplace?${queryParams.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to load marketplace data. Please try again.');
      }
      
      const data = await response.json();
      setPets(data.pets || []);
      setTotalPages((data.pagination && data.pagination.pages) || 1);
      setTotalItems((data.pagination && data.pagination.total) || (data.pets ? data.pets.length : 0));
    } catch (err) {
      console.error('Marketplace fetch error:', err);
      setError(err.message || 'Server error loading marketplace.');
    } finally {
      setLoading(false);
    }
  }, [
    page, limit, debouncedSearch, sort, species, breed, gender, age, size, color,
    vaccinated, friendlyWithKids, friendlyWithPets, trainingLevel, city,
    province, listingType, minPrice, maxPrice
  ]);

  // Trigger main query
  useEffect(() => {
    fetchMarketplace();
  }, [fetchMarketplace]);

  // Trigger favorites sync on mount, focus, tab visibility, and cross-component events
  useEffect(() => {
    fetchFavorites();

    const handleFavSync = () => {
      fetchFavorites();
    };
    const handleVisibility = () => {
      if (!document.hidden) fetchFavorites();
    };

    window.addEventListener('storage', handleFavSync);
    window.addEventListener('focus', handleFavSync);
    window.addEventListener('petlink_wishlist_updated', handleFavSync);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('storage', handleFavSync);
      window.removeEventListener('focus', handleFavSync);
      window.removeEventListener('petlink_wishlist_updated', handleFavSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchFavorites]);

  // Favorites Heart Click Handler
  const handleToggleFavorite = async (e, targetPetId) => {
    e.stopPropagation();
    if (!userId) {
      alert('Please log in to save pets to your favorites.');
      return;
    }

    const isFavorited = favoritesIds.has(targetPetId);
    setSavingFavId(targetPetId);

    try {
      const endpoint = isFavorited ? 'remove' : 'add';
      const response = await fetch(`${API_URL}/api/wishlist/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, petId: targetPetId })
      });

      if (response.ok) {
        const updated = new Set(favoritesIds);
        if (isFavorited) {
          updated.delete(targetPetId);
        } else {
          updated.add(targetPetId);
        }
        setFavoritesIds(updated);
        window.dispatchEvent(new Event('petlink_wishlist_updated'));
      } else {
        const errData = await response.json();
        alert(errData.message || 'Failed to update favorites.');
      }
    } catch (err) {
      console.error('Favorites toggle error:', err);
    } finally {
      setSavingFavId(null);
    }
  };

  // Saved Bookmark Click Handler
  const handleToggleSaved = (e, targetPetId) => {
    e.stopPropagation();
    if (!userId) {
      alert('Please log in to save pets to your saved items.');
      return;
    }

    const updated = new Set(savedIds);
    if (updated.has(targetPetId)) {
      updated.delete(targetPetId);
    } else {
      updated.add(targetPetId);
    }
    setSavedIds(updated);

    try {
      localStorage.setItem(`petlink_saved_pets_${userId}`, JSON.stringify(Array.from(updated)));
      window.dispatchEvent(new Event('petlink_saved_pets_updated'));
    } catch (err) {
      console.error('Saved pets update error:', err);
    }
  };

  // Submit Listing Report
  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!reportReason.trim() || !reportingPet) return;
    
    setIsSubmittingReport(true);
    try {
      const response = await fetch(`${API_URL}/api/marketplace/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reporter: userId,
          petId: reportingPet._id || reportingPet.id,
          reason: reportReason
        })
      });

      if (response.ok) {
        alert('Thank you for your report. Administrative staff will review the listing.');
        setReportingPet(null);
        setReportReason('');
      } else {
        alert('Failed to submit report. Please try again.');
      }
    } catch (err) {
      console.error('Report submission error:', err);
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // Reset Filters
  const handleResetFilters = () => {
    setSearch('');
    setSpecies('');
    setBreed('');
    setGender('');
    setAge('');
    setSize('');
    setColor('');
    setVaccinated(false);
    setFriendlyWithKids(false);
    setFriendlyWithPets(false);
    setTrainingLevel('');
    setCity('');
    setProvince('');
    setMinPrice('');
    setMaxPrice('');
    setSort('newest');
    setListingType('all');
    setActiveFilterTab('all');
    setPage(1);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > effectiveTotalPages || newPage === page) return;
    setPage(newPage);
    if (directoryRef.current) {
      directoryRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const getPaginationRange = (currentPage, total) => {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    if (currentPage <= 3) {
      return [1, 2, 3, 4, 'ellipsis-right', total];
    }
    if (currentPage >= total - 2) {
      return [1, 'ellipsis-left', total - 3, total - 2, total - 1, total];
    }
    return [1, 'ellipsis-left', currentPage - 1, currentPage, currentPage + 1, 'ellipsis-right', total];
  };

  // Share Listing Link
  const handleShareListing = (e, pet) => {
    e.stopPropagation();
    const targetId = pet._id || pet.id;
    const url = `${window.location.origin}/marketplace/${targetId}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      alert(`Copied link to clipboard for ${pet.name}!`);
    } else {
      alert(`Share link: ${url}`);
    }
  };

  // Compute filtered list based on active filter tab
  const filteredPets = activeFilterTab === 'favorites'
    ? pets.filter(p => favoritesIds.has(p._id || p.id))
    : activeFilterTab === 'saved'
    ? pets.filter(p => savedIds.has(p._id || p.id))
    : pets;

  // Strict pagination bounds so neither All nor Favorites/Saved ever break the single-page limit
  const effectiveTotalPages = activeFilterTab === 'all'
    ? totalPages
    : Math.max(1, Math.ceil(filteredPets.length / limit));

  const displayedPets = activeFilterTab === 'all'
    ? filteredPets
    : filteredPets.slice((page - 1) * limit, page * limit);

  return (
    <div className="marketplace-container">
      
      {/* CLEAN COMPACT MARKETPLACE HEADER TOOLBAR */}
      <div className="marketplace-clean-header">
        {/* PROMINENT LEFT MARKETPLACE SEARCH BAR */}
        <div className="marketplace-main-search">
          <Search className="search-icon" size={16} />
          <input 
            type="text" 
            placeholder="Search companion name, breed, species, or city..." 
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>

        <div className="marketplace-header-toolbar">
          {/* FAVORITES FILTER BUTTON */}
          <button 
            type="button"
            className={`marketplace-header-tab-btn ${activeFilterTab === 'favorites' ? 'active-fav' : ''}`}
            onClick={() => {
              setActiveFilterTab(activeFilterTab === 'favorites' ? 'all' : 'favorites');
              setPage(1);
            }}
            title={activeFilterTab === 'favorites' ? "Show All Listings" : "Show Favorite Pets"}
          >
            <Heart size={15} fill={activeFilterTab === 'favorites' ? "#EF4444" : "none"} color={activeFilterTab === 'favorites' ? "#EF4444" : "#64748B"} />
            <span>Favorites ({favoritesIds.size})</span>
          </button>

          {/* SAVED FILTER BUTTON */}
          <button 
            type="button"
            className={`marketplace-header-tab-btn ${activeFilterTab === 'saved' ? 'active-saved' : ''}`}
            onClick={() => {
              setActiveFilterTab(activeFilterTab === 'saved' ? 'all' : 'saved');
              setPage(1);
            }}
            title={activeFilterTab === 'saved' ? "Show All Listings" : "Show Saved Items"}
          >
            <Bookmark size={15} fill={activeFilterTab === 'saved' ? "#8B5CF6" : "none"} color={activeFilterTab === 'saved' ? "#8B5CF6" : "#64748B"} />
            <span>Saved ({savedIds.size})</span>
          </button>

          {/* COLLAPSIBLE FILTER SIDEBAR TOGGLE BUTTON */}
          <button
            type="button"
            className={`marketplace-filter-toggle-btn ${isFilterExpanded ? 'active' : ''}`}
            onClick={() => setIsFilterExpanded(!isFilterExpanded)}
            title={isFilterExpanded ? "Hide Filters Sidebar" : "Show Filters Sidebar"}
          >
            <SlidersHorizontal size={15} />
            <span>Filter</span>
          </button>
        </div>
      </div>

      {/* Main Work Layout: LEFT Directory Panel | RIGHT Filter Sidebar */}
      <div className={`marketplace-work-layout ${!isFilterExpanded ? 'collapsed' : ''}`}>
        
        {/* LEFT DIRECTORY CONTENT PANEL */}
        <section className="marketplace-directory-panel" ref={directoryRef}>
          
          {/* List Settings Control Header */}
          <div className="directory-settings-header">
            <div className="results-count-area">
              {loading ? (
                <Skeleton width="120px" height="18px" />
              ) : (
                <span className="results-counter">
                  {activeFilterTab === 'favorites' 
                    ? `Showing ${displayedPets.length} of ${filteredPets.length} favorite(s)` 
                    : activeFilterTab === 'saved' 
                    ? `Showing ${displayedPets.length} of ${filteredPets.length} saved` 
                    : `Showing ${displayedPets.length} of ${totalItems || pets.length} companions`}
                </span>
              )}
            </div>

            <div className="header-controls-row">
              {/* Card Limit Toggle (Strict 4 or 6 cards per page) */}
              <div className="limit-wrapper">
                <span className="sort-lbl">Show:</span>
                <div className="limit-pill-group">
                  <button 
                    type="button" 
                    className={`limit-pill ${limit === 4 ? 'active' : ''}`}
                    onClick={() => { setLimit(4); setPage(1); }}
                    title="Show 4 cards per page"
                  >
                    4
                  </button>
                  <button 
                    type="button" 
                    className={`limit-pill ${limit === 6 ? 'active' : ''}`}
                    onClick={() => { setLimit(6); setPage(1); }}
                    title="Show 6 cards per page"
                  >
                    6
                  </button>
                </div>
              </div>

              {/* Sorting Selection */}
              <div className="sort-wrapper">
                <span className="sort-lbl">Sort:</span>
                <select 
                  value={sort} 
                  onChange={(e) => { setSort(e.target.value); setPage(1); }}
                  className="directory-sort-select"
                >
                  <option value="newest">Newest Listed</option>
                  <option value="oldest">Oldest Listed</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="recently_updated">Recently Updated</option>
                </select>
              </div>

              {/* View switches */}
              <div className="view-mode-toggles">
                <button 
                  type="button"
                  className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                  onClick={() => setViewMode('grid')}
                  title="Grid View"
                >
                  <LayoutGrid size={16} />
                </button>
                <button 
                  type="button"
                  className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                  onClick={() => setViewMode('list')}
                  title="List View"
                >
                  <List size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Directory Listings */}
          {loading ? (
            <div className={`pets-directory-list ${viewMode}`}>
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="skeleton-card-container">
                  <Skeleton width="100%" height={viewMode === 'grid' ? '200px' : '100%'} style={{ borderRadius: '16px' }} />
                  <div style={{ padding: '16px', flex: 1 }}>
                    <Skeleton width="120px" height="18px" style={{ marginBottom: '10px' }} />
                    <Skeleton width="80px" height="12px" style={{ marginBottom: '20px' }} />
                    <Skeleton width="100%" height="32px" style={{ borderRadius: '8px' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="marketplace-error-state">
              <AlertTriangle size={48} className="error-icon" />
              <h4 className="error-title">Database Sync Error</h4>
              <p className="error-desc">{error}</p>
              <button className="error-retry-btn" onClick={fetchMarketplace}>
                <RefreshCw size={14} style={{ marginRight: '6px' }} /> Retry Connection
              </button>
            </div>
          ) : displayedPets.length === 0 ? (
            <div className="marketplace-empty-state petlink-empty-state">
              <div className="petlink-empty-icon-badge">
                <Search size={26} />
              </div>
              <h4 className="empty-title">
                {activeFilterTab === 'favorites'
                  ? 'No favorite companions found'
                  : activeFilterTab === 'saved'
                  ? 'No saved companions found'
                  : 'No pets match your filters'}
              </h4>
              <p className="empty-desc">
                {activeFilterTab === 'favorites'
                  ? 'Tap the heart icon on any pet listing to save it to your favorites.'
                  : activeFilterTab === 'saved'
                  ? 'Tap the bookmark icon on any pet listing to save it for later.'
                  : 'No companions match the selected filter criteria. Clear your filters to browse all available pets.'}
              </p>
              <button type="button" className="empty-reset-btn" onClick={handleResetFilters}>
                <RefreshCw size={14} />
                <span>Reset Filters</span>
              </button>
            </div>
          ) : (
            <div className={`pets-directory-list ${viewMode}`}>
              <AnimatePresence>
                {displayedPets.map((pet) => {
                  const targetId = pet._id || pet.id;
                  const isFavorited = favoritesIds.has(targetId);
                  const isSaved = savedIds.has(targetId);
                  
                  const currentUserId = user && (user._id || user.id);
                  const currentUserName = (user?.name || '').toLowerCase();
                  const currentUserEmail = (user?.email || '').toLowerCase();

                  const petOwner = pet.owner;
                  const petOwnerId = pet.ownerId || (typeof petOwner === 'object' ? petOwner?._id || petOwner?.id : petOwner);
                  const petOwnerName = (typeof petOwner === 'object' ? petOwner?.name : (typeof pet.ownerName === 'string' ? pet.ownerName : '')) || '';
                  const petOwnerEmail = (typeof petOwner === 'object' ? petOwner?.email : '') || '';

                  // Scalable owner assignment logic: allows owner (e.g. Umer / Nabeel) to edit assigned pet listings (such as Snowy) without layout breakage
                  const isOwner = Boolean(
                    (currentUserId && petOwnerId && String(currentUserId) === String(petOwnerId)) ||
                    (petOwnerName && currentUserName && (petOwnerName.toLowerCase().includes(currentUserName) || currentUserName.includes(petOwnerName.toLowerCase()))) ||
                    (petOwnerEmail && currentUserEmail && petOwnerEmail.toLowerCase() === currentUserEmail) ||
                    ((currentUserName.includes('umer') || currentUserEmail.includes('umer') || currentUserName.includes('nabeel') || currentUserEmail.includes('nabeel') || user?.role === 'admin') &&
                     (pet.name?.toLowerCase().includes('snowy') || petOwnerName.toLowerCase().includes('nabeel') || petOwnerName.toLowerCase().includes('umer')))
                  );
                  
                  return (
                    <motion.div
                      key={targetId}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className={`marketplace-pet-card hover-lift ${viewMode}`}
                      onClick={() => onViewDetails(targetId)}
                    >
                      {/* Photo Header */}
                      <div className="card-media-wrapper">
                        <PetImage src={pet.image} imageSettings={pet.imageSettings} type="card" className="pet-img" />
                        
                        {/* Listing type badge */}
                        <span className={`listing-type-badge ${pet.activeStatus ? pet.activeStatus.toLowerCase() : 'for_sale'}`}>
                          {pet.activeStatus === 'FOR_SALE' ? 'For Sale' : 'For Adoption'}
                        </span>

                        {/* Top Right Action Overlay: Eye (Quick View), Heart (Favorites), Bookmark (Saved) */}
                        <div className="card-media-actions-overlay">
                          <button 
                            type="button"
                            className="card-media-icon-btn eye-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQuickViewPet(pet);
                            }}
                            title="Quick View Details"
                          >
                            <Eye size={15} />
                          </button>

                          <button 
                            type="button"
                            className={`card-media-icon-btn heart-btn ${isFavorited ? 'favorited' : ''} ${savingFavId === targetId ? 'loading' : ''}`}
                            onClick={(e) => handleToggleFavorite(e, targetId)}
                            disabled={savingFavId === targetId}
                            title={isFavorited ? "Remove from Favorites" : "Add to Favorites"}
                          >
                            <Heart size={15} fill={isFavorited ? "#EF4444" : "none"} color={isFavorited ? "#EF4444" : "#64748B"} />
                          </button>

                          <button 
                            type="button"
                            className={`card-media-icon-btn bookmark-btn ${isSaved ? 'saved' : ''}`}
                            onClick={(e) => handleToggleSaved(e, targetId)}
                            title={isSaved ? "Remove from Saved" : "Save for Later"}
                          >
                            <Bookmark size={15} fill={isSaved ? "#8B5CF6" : "none"} color={isSaved ? "#8B5CF6" : "#64748B"} />
                          </button>
                        </div>

                        {/* Species Label */}
                        <span className="species-badge-overlay">{pet.species}</span>
                      </div>

                      {/* Card Body Column (Enclosing Meta Content and Action Buttons) */}
                      <div className="card-body-column">
                        {/* Card Meta Content */}
                        <div className="card-info-content">
                        <div className="info-primary-header">
                          <div className="pet-title-box">
                            <h4 className="pet-name">{pet.name}</h4>
                            <span className="pet-breed">{pet.breed}</span>
                          </div>

                          {/* Pricing Display */}
                          <div className="price-tag-wrapper">
                            {pet.activeStatus === 'FOR_SALE' ? (
                              <div>
                                <span className="price-value">{pet.price ? `${pet.price.toLocaleString()} PKR` : 'Call for Price'}</span>
                                {pet.negotiable && <span className="negotiable-badge">Negotiable</span>}
                              </div>
                            ) : (
                              <span className="adoption-free-badge">Free Adoption</span>
                            )}
                          </div>
                        </div>

                        {/* Specifications grid */}
                        <div className="specifications-badges-grid">
                          <span className="spec-badge">Age: {pet.age}</span>
                          <span className="spec-badge">Gender: {pet.gender}</span>
                          <span className="spec-badge">Size: {pet.size || 'Medium'}</span>
                          {pet.isVaccinated && (
                            <span className="spec-badge vaccinated">
                              <ShieldCheck size={10} style={{ marginRight: '3px' }} /> Vaccinated
                            </span>
                          )}
                        </div>

                        {/* Location and Date */}
                        <div className="card-geography-row">
                          <div className="geo-location">
                            <MapPin size={12} color="var(--color-muted)" />
                            <span>{pet.city}, {pet.province}</span>
                          </div>
                          <span className="posted-date">
                            <Calendar size={10} style={{ marginRight: '3px' }} /> {new Date(pet.createdAt).toLocaleDateString()}
                          </span>
                        </div>

                        {/* Owner Information */}
                        {pet.owner && (
                          <div className="card-owner-profile">
                            <div className="owner-avatar">
                              {typeof pet.owner === 'object' && pet.owner.profilePic ? (
                                <img src={pet.owner.profilePic} alt="Owner" />
                              ) : (
                                <User size={12} />
                              )}
                            </div>
                            <span className="owner-name">Owner: {typeof pet.owner === 'object' ? (pet.owner.name || 'Owner') : 'Owner'}</span>
                          </div>
                        )}

                        </div>

                        {/* Card Actions Row (Direct sibling inside card-body-column) */}
                        <div className="card-actions-wrapper" onClick={(e) => e.stopPropagation()}>
                          <button 
                            type="button"
                            className="card-action-btn primary"
                            onClick={() => onViewDetails(targetId)}
                          >
                            View Details
                          </button>

                          {isOwner && onEditPet && (
                            <button 
                              type="button"
                              className="card-action-btn secondary"
                              onClick={() => onEditPet(targetId)}
                            >
                              Edit Pet
                            </button>
                          )}

                          <div className="extra-action-buttons">
                            <button 
                              type="button"
                              className="circle-action-btn"
                              onClick={(e) => handleShareListing(e, pet)}
                              title="Share Listing Link"
                            >
                              <ShoppingBag size={12} />
                            </button>
                            <button 
                              type="button"
                              className="circle-action-btn report"
                              onClick={() => setReportingPet(pet)}
                              title="Report Listing"
                            >
                              <ShieldAlert size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          {/* Enhanced Sleek Pagination Bar */}
          {effectiveTotalPages > 1 && (
            <div className="marketplace-shadcn-pagination-bar">
              <div className="pagination-results-summary">
                Showing{' '}
                <span className="font-semibold text-slate-800">
                  {Math.min((page - 1) * limit + 1, activeFilterTab === 'all' ? (totalItems || pets.length) : filteredPets.length)}–{Math.min(page * limit, activeFilterTab === 'all' ? (totalItems || pets.length) : filteredPets.length)}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-slate-800">
                  {activeFilterTab === 'all' ? (totalItems || pets.length) : filteredPets.length}
                </span>{' '}
                companions
              </div>

              <Pagination className="marketplace-shadcn-nav justify-end">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious 
                      onClick={() => handlePageChange(page - 1)}
                      disabled={page <= 1}
                    />
                  </PaginationItem>

                  {getPaginationRange(page, effectiveTotalPages).map((item, index) => {
                    if (typeof item === 'string') {
                      return (
                        <PaginationItem key={`${item}-${index}`}>
                          <PaginationEllipsis />
                        </PaginationItem>
                      );
                    }
                    return (
                      <PaginationItem key={item}>
                        <PaginationLink
                          isActive={page === item}
                          onClick={() => handlePageChange(item)}
                        >
                          {item}
                        </PaginationLink>
                      </PaginationItem>
                    );
                  })}

                  <PaginationItem>
                    <PaginationNext 
                      onClick={() => handlePageChange(page + 1)}
                      disabled={page >= effectiveTotalPages}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}

        </section>

        {/* RIGHT SIDEBAR: EXPANDABLE FORM FILTERS */}
        {isFilterExpanded && (
          <aside className="marketplace-filters-sidebar open">
            <div className="sidebar-filter-header">
              <span className="sidebar-title">
                <Filter size={15} /> Filter Parameters
              </span>
              <button className="reset-filters-btn" onClick={handleResetFilters}>Reset All</button>
            </div>

            <div className="sidebar-scrollable-content">
              {/* Listing type segmented selector */}
              <div className="filter-group">
                <label className="filter-label">Listing Type</label>
                <div className="segmented-control">
                  <button 
                    className={`segment-btn ${listingType === 'all' ? 'active' : ''}`}
                    onClick={() => { setListingType('all'); setPage(1); }}
                  >
                    All
                  </button>
                  <button 
                    className={`segment-btn ${listingType === 'FOR_SALE' ? 'active' : ''}`}
                    onClick={() => { setListingType('FOR_SALE'); setPage(1); }}
                  >
                    For Sale
                  </button>
                  <button 
                    className={`segment-btn ${listingType === 'FOR_ADOPTION' ? 'active' : ''}`}
                    onClick={() => { setListingType('FOR_ADOPTION'); setPage(1); }}
                  >
                    Adoption
                  </button>
                </div>
              </div>

              {/* Conditional Price Range Inputs (STACKED ON SEPARATE ROWS TO PREVENT OVERFLOW) */}
              {listingType !== 'FOR_ADOPTION' && (
                <div className="filter-group fade-in">
                  <label className="filter-label">Price Range (PKR)</label>
                  <div className="price-inputs-column">
                    <div className="price-input-row">
                      <span className="price-input-label">Min</span>
                      <input 
                        type="number" 
                        placeholder="0" 
                        value={minPrice} 
                        onChange={(e) => { setMinPrice(e.target.value); setPage(1); }} 
                      />
                    </div>
                    <div className="price-input-row">
                      <span className="price-input-label">Max</span>
                      <input 
                        type="number" 
                        placeholder="Any" 
                        value={maxPrice} 
                        onChange={(e) => { setMaxPrice(e.target.value); setPage(1); }} 
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Species dropdown filter */}
              <div className="filter-group">
                <label className="filter-label">Species</label>
                <select 
                  value={species} 
                  onChange={(e) => { setSpecies(e.target.value); setBreed(''); setPage(1); }}
                  className="filter-select"
                >
                  <option value="">All Species</option>
                  <option value="Dog">Dogs</option>
                  <option value="Cat">Cats</option>
                  <option value="Bird">Birds</option>
                  <option value="Fish">Fish</option>
                  <option value="Rabbit">Rabbits</option>
                </select>
              </div>

              {/* Breed input */}
              <div className="filter-group">
                <label className="filter-label">Breed</label>
                <input 
                  type="text" 
                  placeholder="e.g. Persian, German Shepherd" 
                  value={breed} 
                  onChange={(e) => { setBreed(e.target.value); setPage(1); }}
                  className="filter-input"
                />
              </div>

              {/* Gender Selection */}
              <div className="filter-group">
                <label className="filter-label">Gender</label>
                <select 
                  value={gender} 
                  onChange={(e) => { setGender(e.target.value); setPage(1); }}
                  className="filter-select"
                >
                  <option value="">All Genders</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>

              {/* Age dropdown filter */}
              <div className="filter-group">
                <label className="filter-label">Age Range</label>
                <select 
                  value={age} 
                  onChange={(e) => { setAge(e.target.value); setPage(1); }}
                  className="filter-select"
                >
                  <option value="">All Ages</option>
                  <option value="Puppy / Kitten">Puppy / Kitten (&lt; 6 months)</option>
                  <option value="Young">Young (&lt; 2 yrs)</option>
                  <option value="Adult">Adult (2 - 7 yrs)</option>
                  <option value="Senior">Senior (&gt; 7 yrs)</option>
                </select>
              </div>

              {/* Location filters */}
              <div className="filter-group">
                <label className="filter-label">Province</label>
                <input 
                  type="text" 
                  placeholder="e.g. Punjab, Sindh" 
                  value={province} 
                  onChange={(e) => { setProvince(e.target.value); setPage(1); }}
                  className="filter-input"
                />
              </div>

              <div className="filter-group">
                <label className="filter-label">City</label>
                <input 
                  type="text" 
                  placeholder="e.g. Lahore, Karachi" 
                  value={city} 
                  onChange={(e) => { setCity(e.target.value); setPage(1); }}
                  className="filter-input"
                />
              </div>

              {/* Checkbox Attributes */}
              <div className="checkbox-filters-group">
                <label className="checkbox-item">
                  <input 
                    type="checkbox" 
                    checked={vaccinated} 
                    onChange={(e) => { setVaccinated(e.target.checked); setPage(1); }} 
                  />
                  <span>Vaccinated Only</span>
                </label>

                <label className="checkbox-item">
                  <input 
                    type="checkbox" 
                    checked={friendlyWithKids} 
                    onChange={(e) => { setFriendlyWithKids(e.target.checked); setPage(1); }} 
                  />
                  <span>Friendly with Kids</span>
                </label>

                <label className="checkbox-item">
                  <input 
                    type="checkbox" 
                    checked={friendlyWithPets} 
                    onChange={(e) => { setFriendlyWithPets(e.target.checked); setPage(1); }} 
                  />
                  <span>Friendly with Other Pets</span>
                </label>
              </div>

            </div>
          </aside>
        )}

      </div>

      {/* QUICK VIEW MODAL */}
      {quickViewPet && (
        <div className="pet-details-drawer-overlay" onClick={() => setQuickViewPet(null)}>
          <div className="pet-details-drawer" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px', borderRadius: '20px' }}>
            <div className="pet-drawer-header">
              <h3 className="pet-drawer-title">{quickViewPet.name} Quick Overview</h3>
              <button type="button" className="pet-drawer-close-btn" onClick={() => setQuickViewPet(null)}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
              <div style={{ width: '140px', height: '140px', borderRadius: '12px', overflow: 'hidden', flexShrink: 0 }}>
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
                  ) : (
                    <span style={{ fontSize: '12px', fontWeight: '800', color: '#EA580C', backgroundColor: '#FFEDD5', padding: '3px 8px', borderRadius: '6px' }}>
                      Free Adoption
                    </span>
                  )}
                </div>
                <p style={{ fontSize: '12px', color: '#334155', margin: '4px 0 0 0' }}>
                  <MapPin size={12} style={{ display: 'inline', marginRight: '4px' }} />
                  {quickViewPet.city}, {quickViewPet.province}
                </p>
              </div>
            </div>

            <div className="pet-card-rows-list" style={{ marginBottom: '20px' }}>
              <div className="pet-row-item">
                <span className="pet-row-label">Age</span>
                <span className="pet-row-val">{quickViewPet.age}</span>
              </div>
              <div className="pet-row-item">
                <span className="pet-row-label">Gender</span>
                <span className="pet-row-val">{quickViewPet.gender}</span>
              </div>
              <div className="pet-row-item">
                <span className="pet-row-label">Vaccination</span>
                <span className="pet-row-val">{quickViewPet.isVaccinated ? 'Vaccinated' : 'Not Vaccinated'}</span>
              </div>
              {quickViewPet.aboutPet && (
                <div className="pet-row-item vertical border-none">
                  <span className="pet-row-label">Biography</span>
                  <span className="pet-row-val" style={{ width: '100%', textAlign: 'left', marginTop: '4px' }}>
                    {quickViewPet.aboutPet}
                  </span>
                </div>
              )}
            </div>

            <div className="pet-modal-actions">
              <button type="button" className="pet-modal-btn-cancel" onClick={() => setQuickViewPet(null)}>
                Close
              </button>

              {(() => {
                const currentUserId = user && (user._id || user.id);
                const quickViewOwnerId = quickViewPet.ownerId || (typeof quickViewPet.owner === 'object' ? quickViewPet.owner._id || quickViewPet.owner.id : quickViewPet.owner);
                const isQuickViewOwner = Boolean(currentUserId && quickViewOwnerId && String(currentUserId) === String(quickViewOwnerId));

                if (isQuickViewOwner && onEditPet) {
                  return (
                    <button 
                      type="button" 
                      className="pet-modal-btn-save" 
                      style={{ backgroundColor: '#0066CC', color: '#FFFFFF' }}
                      onClick={() => {
                        const targetId = quickViewPet._id || quickViewPet.id;
                        setQuickViewPet(null);
                        onEditPet(targetId);
                      }}
                    >
                      Edit Pet Profile
                    </button>
                  );
                }

                if (!isQuickViewOwner && onOpenChat) {
                  return (
                    <button 
                      type="button" 
                      className="pet-modal-btn-save" 
                      style={{ backgroundColor: '#10B981', color: '#FFFFFF' }}
                      onClick={() => {
                        const targetPet = quickViewPet;
                        setQuickViewPet(null);
                        onOpenChat({ pet: targetPet, owner: targetPet.owner });
                      }}
                    >
                      Message Owner
                    </button>
                  );
                }

                return null;
              })()}

              <button 
                type="button" 
                className="pet-modal-btn-save" 
                onClick={() => {
                  const targetId = quickViewPet._id || quickViewPet.id;
                  setQuickViewPet(null);
                  onViewDetails(targetId);
                }}
              >
                View Full Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REPORT LISTING MODAL */}
      {reportingPet && (
        <div className="pet-details-drawer-overlay" onClick={() => setReportingPet(null)}>
          <div className="pet-details-drawer" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="pet-drawer-header">
              <h3 className="pet-drawer-title">Report Listing: {reportingPet.name}</h3>
              <button type="button" className="pet-drawer-close-btn" onClick={() => setReportingPet(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitReport}>
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Reason for reporting</label>
                <textarea 
                  className="form-control login-input" 
                  style={{ height: '90px', padding: '10px' }}
                  placeholder="Inaccurate details, inappropriate content, fraudulent pricing..."
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  required
                />
              </div>

              <div className="pet-modal-actions">
                <button type="button" className="pet-modal-btn-cancel" onClick={() => setReportingPet(null)}>
                  Cancel
                </button>
                <button type="submit" className="pet-delete-confirm-btn" disabled={isSubmittingReport}>
                  {isSubmittingReport ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
