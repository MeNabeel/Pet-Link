import API_URL from '@/config';
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { 
  MapPin, 
  Star, 
  Truck, 
  Calendar, 
  Scissors, 
  Building2, 
  Check, 
  Clock, 
  MessageSquare, 
  AlertTriangle, 
  X, 
  PawPrint, 
  ShieldCheck, 
  Info, 
  ArrowLeft, 
  ChevronRight, 
  ChevronDown,
  ChevronUp,
  Activity, 
  Heart,
  Lock,
  CheckCircle2,
  CreditCard,
  Banknote
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { getAuthHeaders } from '../utils/authHeaders';
import { toast } from '../utils/toast';
import './ShelterDetails.css';

const ACTIVE_BOOKING_STATUSES = ['Pending', 'Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In'];

const formatLocalYMD = (dateObj) => {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addDaysToYMD = (ymdStr, daysToAdd) => {
  if (!ymdStr) return '';
  const [y, m, d] = ymdStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + daysToAdd);
  return formatLocalYMD(dt);
};

const formatReadableDate = (ymdStr) => {
  if (!ymdStr) return 'Select date';
  const [y, m, d] = ymdStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (isNaN(dt.getTime())) return ymdStr;
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

export default function ShelterDetails({ user, shelterId, onBack, onOpenChat, onTrackStays }) {
  const [shelter, setShelter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userPets, setUserPets] = useState([]);
  const [userBookings, setUserBookings] = useState([]);

  // Booking Flow Stepper states
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [bookStep, setBookStep] = useState(1);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [checkInDate, setCheckInDate] = useState('');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [pickupOption, setPickupOption] = useState('No Pickup');
  const [pickupAddress, setPickupAddress] = useState(user?.address || '');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash at Shelter');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingSuccessInfo, setBookingSuccessInfo] = useState(null);
  
  // Reviews Accordion & Sorting
  const [isReviewsOpen, setIsReviewsOpen] = useState(false);
  const [reviewSort, setReviewSort] = useState('newest');

  const todayStr = useMemo(() => formatLocalYMD(new Date()), []);
  const userId = user?._id || user?.id;

  const fetchDetails = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/shelter/public/${shelterId}`);
      if (res.ok) {
        const data = await res.json();
        setShelter(data);
        if (data.services?.length > 0) {
          setSelectedServiceId(data.services[0].id);
        } else {
          setSelectedServiceId('default');
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchUserPetsAndBookings = async () => {
    if (!userId) return;
    try {
      const [petsRes, bookingsRes] = await Promise.all([
        fetch(`${API_URL}/api/pets/owner/${userId}`),
        fetch(`${API_URL}/api/shelter/user/bookings`, {
          headers: getAuthHeaders(user)
        })
      ]);

      let petsData = [];
      let bookingsData = [];

      if (petsRes.ok) {
        const parsedPets = await petsRes.json();
        petsData = Array.isArray(parsedPets) ? parsedPets : [];
        setUserPets(petsData);
      }

      if (bookingsRes.ok) {
        const parsedBookings = await bookingsRes.json();
        bookingsData = Array.isArray(parsedBookings) ? parsedBookings : [];
        setUserBookings(bookingsData);
      }

      const activePetIds = new Set(
        bookingsData
          .filter(b => ACTIVE_BOOKING_STATUSES.includes(b.status))
          .map(b => String(b.petId))
      );

      const firstAvailable = petsData.find(
        p => (p.activeStatus || '').toUpperCase() !== 'IN_SHELTER' && !activePetIds.has(String(p._id || p.id))
      );

      setSelectedPetId(prev => {
        const stillAvailable = petsData.some(
          p =>
            String(p._id || p.id) === String(prev) &&
            (p.activeStatus || '').toUpperCase() !== 'IN_SHELTER' &&
            !activePetIds.has(String(p._id || p.id))
        );
        if (stillAvailable) return prev;
        return firstAvailable ? (firstAvailable._id || firstAvailable.id) : '';
      });
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchDetails();
    fetchUserPetsAndBookings();
  }, [shelterId, userId]);

  const activeBookingByPetId = useMemo(() => {
    const map = new Map();
    userBookings.forEach(b => {
      if (ACTIVE_BOOKING_STATUSES.includes(b.status) && b.petId && !map.has(String(b.petId))) {
        map.set(String(b.petId), b);
      }
    });
    return map;
  }, [userBookings]);

  const isPetInShelter = (pet) => {
    if (!pet) return false;
    const pid = String(pet._id || pet.id);
    return (pet.activeStatus || '').toUpperCase() === 'IN_SHELTER' || activeBookingByPetId.has(pid);
  };

  const availablePets = useMemo(
    () => userPets.filter(p => !isPetInShelter(p)),
    [userPets, activeBookingByPetId]
  );

  const openBookingModal = () => {
    setBookingError('');
    setBookingSuccessInfo(null);
    setBookStep(1);
    if (!checkInDate) {
      const tomorrow = addDaysToYMD(todayStr, 1);
      setCheckInDate(todayStr);
      setCheckOutDate(tomorrow);
    }
    setPickupOption('No Pickup');
    setPickupAddress(user?.address || '');
    setIsBookOpen(true);
    fetchUserPetsAndBookings();
  };

  const closeBookingModal = () => {
    if (submitting) return;
    setIsBookOpen(false);
    setBookingError('');
    setBookingSuccessInfo(null);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px', minHeight: '40vh', justifyContent: 'center' }}>
        <div className="spinner-loader" style={{ borderColor: '#0066CC', width: '32px', height: '32px' }}></div>
        <p style={{ marginTop: '12px', color: '#64748B', fontSize: '13px' }}>Loading shelter information...</p>
      </div>
    );
  }

  if (!shelter) {
    return (
      <div style={{ padding: '32px', display: 'flex', flexDirection: 'column', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #E2E8F0', margin: '16px 0' }}>
        <AlertTriangle size={36} color="#EF4444" />
        <h3 style={{ marginTop: '12px', fontSize: '16px', fontWeight: '700', color: '#0F172A' }}>Shelter Details Unavailable</h3>
        <p style={{ marginTop: '4px', fontSize: '13px', color: '#64748B' }}>The requested shelter profile could not be retrieved.</p>
        <button 
          onClick={onBack}
          title="Back to Boarding & Temporary Lodging"
          aria-label="Back"
          style={{ marginTop: '14px', width: '34px', height: '34px', backgroundColor: '#0066CC', color: '#FFFFFF', border: 'none', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <ArrowLeft size={18} color="#FFFFFF" />
        </button>
      </div>
    );
  }

  // Calculate pricing
  const serviceOptions = shelter.services?.length > 0
    ? shelter.services
    : [{
        id: 'default',
        name: 'Standard Pet Boarding',
        description: 'Daily supervised shelter lodging, fresh water, and regular care routines.',
        dailyRate: shelter.dailyRate || 1000,
        maxCapacity: shelter.capacity || 10
      }];

  const service = serviceOptions.find(s => s.id === selectedServiceId) || serviceOptions[0];
  const pricePerDay = Number(service.dailyRate || shelter.dailyRate || 1000);
  const selectedPet = userPets.find(p => String(p._id || p.id) === String(selectedPetId)) || null;

  const hasValidDateRange = Boolean(
    checkInDate &&
    checkOutDate &&
    new Date(`${checkOutDate}T00:00:00`) > new Date(`${checkInDate}T00:00:00`)
  );

  const days = hasValidDateRange
    ? Math.max(
        1,
        Math.round(
          (new Date(`${checkOutDate}T00:00:00`) - new Date(`${checkInDate}T00:00:00`)) /
            (1000 * 60 * 60 * 24)
        )
      )
    : 1;

  const minCheckOutDate = checkInDate ? addDaysToYMD(checkInDate, 1) : addDaysToYMD(todayStr, 1);

  const flatPickupFee = shelter.providesPickup && shelter.pickupFeeType === 'Paid' ? Number(shelter.pickupFee || 0) : 0;
  const lodgingSubtotal = pricePerDay * days;
  const appliedPickupFee = pickupOption !== 'No Pickup' ? flatPickupFee : 0;
  const totalAmount = lodgingSubtotal + appliedPickupFee;

  const spacesAvailable = Math.max(0, (shelter.capacity || 10) - (shelter.occupiedSpaces || 0));

  const handleCheckInChange = (val) => {
    setBookingError('');
    setCheckInDate(val);
    if (val) {
      if (!checkOutDate || checkOutDate <= val) {
        setCheckOutDate(addDaysToYMD(val, 1));
      }
    }
  };

  const handleCheckOutChange = (val) => {
    setBookingError('');
    setCheckOutDate(val);
  };

  const applyDurationPreset = (nightCount) => {
    setBookingError('');
    const baseCheckIn = checkInDate && checkInDate >= todayStr ? checkInDate : todayStr;
    setCheckInDate(baseCheckIn);
    setCheckOutDate(addDaysToYMD(baseCheckIn, nightCount));
  };

  const handleNextStep = () => {
    setBookingError('');
    if (bookStep === 1) {
      if (!selectedPetId || !selectedPet || isPetInShelter(selectedPet)) {
        setBookingError('Please select an available pet that is not currently in a shelter.');
        return;
      }
    }
    if (bookStep === 3) {
      if (!checkInDate || !checkOutDate) {
        setBookingError('Please select both a check-in and check-out date.');
        return;
      }
      if (checkInDate < todayStr) {
        setBookingError('Check-in date cannot be in the past.');
        return;
      }
      if (!hasValidDateRange) {
        setBookingError('Check-out date must be at least 1 day after check-in date.');
        return;
      }
    }
    if (bookStep === 4) {
      if (shelter.providesPickup && pickupOption !== 'No Pickup' && !pickupAddress.trim()) {
        setBookingError('Please enter a pickup/drop-off address for home transport.');
        return;
      }
    }
    setBookStep(prev => Math.min(5, prev + 1));
  };

  const handleCreateBooking = async () => {
    setBookingError('');
    if (!selectedPetId || !selectedPet || isPetInShelter(selectedPet)) {
      setBookingError('Selected pet is already in a shelter and cannot be booked again.');
      setBookStep(1);
      return;
    }
    if (!hasValidDateRange) {
      setBookingError('Please select valid check-in and check-out dates.');
      setBookStep(3);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        shelterId: shelter.id,
        serviceId: selectedServiceId && selectedServiceId !== 'default' ? selectedServiceId : null,
        petId: selectedPetId,
        checkInDate: new Date(`${checkInDate}T00:00:00`).toISOString(),
        checkOutDate: new Date(`${checkOutDate}T00:00:00`).toISOString(),
        duration: days,
        pickupOption,
        pickupAddress: pickupOption !== 'No Pickup' ? pickupAddress.trim() : '',
        specialInstructions: specialInstructions.trim(),
        totalAmount,
        pickupFee: appliedPickupFee,
        paymentMethod
      };

      const res = await fetch(`${API_URL}/api/shelter/public/bookings`, {
        method: 'POST',
        headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });

      const responseData = await res.json().catch(() => ({}));

      if (res.ok) {
        await Promise.all([fetchDetails(), fetchUserPetsAndBookings()]);
        window.dispatchEvent(new CustomEvent('petlink_pets_updated'));

        // If user chose online card payment, open checkout
        if (paymentMethod === 'Safepay' && responseData.id) {
          toast.info('Booking created! Opening secure card checkout...', 'Payment');
          try {
            const payRes = await fetch(`${API_URL}/api/shelter/user/bookings/${responseData.id}/pay-safepay`, {
              method: 'POST',
              headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
              body: JSON.stringify({
                returnUrl: `${window.location.origin}${window.location.pathname}`
              })
            });
            const payJson = await payRes.json().catch(() => ({}));
            if (payRes.ok && (payJson.checkoutUrl || payJson.url)) {
              window.location.href = payJson.checkoutUrl || payJson.url;
              return;
            }
            toast.warning(payJson.message || 'Booking saved, but online payment could not start. You can pay later from My Sheltered Pets.');
          } catch (payErr) {
            toast.warning('Booking saved! You can complete online payment from My Sheltered Pets.');
          }
        } else {
          toast.success(`Boarding request for ${selectedPet.name} submitted!`, 'Booking Confirmed');
        }

        setBookingSuccessInfo({
          petName: selectedPet.name,
          shelterName: shelter.name,
          checkInDate,
          checkOutDate,
          days,
          totalAmount,
          paymentMethod
        });
        setSpecialInstructions('');
      } else {
        setBookingError(responseData.message || 'Failed to submit booking request.');
      }
    } catch (err) {
      setBookingError('Error creating booking request: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Facility Icon Helper
  const getFacilityIcon = (facility) => {
    const lower = facility.toLowerCase();
    if (lower.includes('kennel') || lower.includes('room') || lower.includes('indoor')) return <Building2 size={13} color="#0066CC" />;
    if (lower.includes('play') || lower.includes('outdoor') || lower.includes('yard')) return <PawPrint size={13} color="#0066CC" />;
    if (lower.includes('vet') || lower.includes('medical') || lower.includes('doctor')) return <Activity size={13} color="#0066CC" />;
    if (lower.includes('supervision') || lower.includes('24/7') || lower.includes('care')) return <Clock size={13} color="#0066CC" />;
    if (lower.includes('cctv') || lower.includes('security') || lower.includes('camera')) return <ShieldCheck size={13} color="#0066CC" />;
    if (lower.includes('grooming') || lower.includes('bath') || lower.includes('wash')) return <Scissors size={13} color="#0066CC" />;
    if (lower.includes('food') || lower.includes('feed') || lower.includes('diet')) return <Heart size={13} color="#0066CC" />;
    return <Check size={13} color="#0066CC" />;
  };

  const reviewsList = shelter.reviews || [];
  const sortedReviews = [...reviewsList].sort((a, b) => {
    if (reviewSort === 'highest') {
      return (Number(b.rating) || 0) - (Number(a.rating) || 0);
    }
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });

  const dynamicReviewCount = Number(shelter.reviewCount ?? reviewsList.length) || 0;
  const dynamicRating = dynamicReviewCount > 0
    ? Number(
        shelter.averageRating ??
        shelter.rating ??
        (reviewsList.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / reviewsList.length)
      )
    : 0;

  return (
    <div className="marketplace-container fade-in" style={{ padding: '12px 16px', maxWidth: '1280px', margin: '0 auto' }}>
      
      {/* 6. COMPACT HERO SECTION WITH INTEGRATED ICON-ONLY BACK ARROW */}
      <div 
        className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_240px] gap-4 items-center"
        style={{ 
          backgroundColor: '#FFFFFF', 
          borderRadius: '12px', 
          border: '1px solid #E2E8F0', 
          padding: '12px 16px', 
          marginBottom: '12px',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
        }}
      >
        {/* Left + Center Hero Content */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          
          {/* ICON-ONLY BACK ARROW BUTTON */}
          <button 
            onClick={onBack}
            title="Back to Boarding & Temporary Lodging"
            aria-label="Back to Boarding & Temporary Lodging"
            style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              width: '34px', 
              height: '34px', 
              backgroundColor: '#F8FAFC', 
              border: '1px solid #CBD5E1', 
              borderRadius: '8px', 
              cursor: 'pointer', 
              color: '#0066CC',
              flexShrink: 0,
              transition: 'all 0.15s ease'
            }}
            onMouseOver={(e) => { e.currentTarget.style.backgroundColor = '#EFF6FF'; e.currentTarget.style.borderColor = '#0066CC'; }}
            onMouseOut={(e) => { e.currentTarget.style.backgroundColor = '#F8FAFC'; e.currentTarget.style.borderColor = '#CBD5E1'; }}
          >
            <ArrowLeft size={18} color="#0066CC" />
          </button>

          {/* Shelter Image */}
          <div style={{ position: 'relative', width: '110px', height: '85px', flexShrink: 0, borderRadius: '8px', overflow: 'hidden', border: '1px solid #E2E8F0' }}>
            <img 
              src={shelter.logo || 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=800'} 
              alt={shelter.name} 
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>

          {/* Center Info */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '18px', fontWeight: '800', color: '#0F172A', margin: 0, lineHeight: 1.2 }}>{shelter.name}</h1>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '1px 6px', backgroundColor: '#F0FDF4', border: '1px solid #DCFCE7', borderRadius: '10px', color: '#166534', fontSize: '10px', fontWeight: '700' }}>
                <Check size={11} color="#166534" /> Verified
              </span>
            </div>

            {/* Rating & Location */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px', fontSize: '12px', color: '#64748B', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Star size={13} fill={dynamicReviewCount > 0 ? '#F59E0B' : 'none'} color="#F59E0B" />
                {dynamicReviewCount > 0 ? (
                  <>
                    <span style={{ fontWeight: '700', color: '#0F172A' }}>{dynamicRating.toFixed(1)}</span>
                    <span>({dynamicReviewCount} {dynamicReviewCount === 1 ? 'review' : 'reviews'})</span>
                  </>
                ) : (
                  <span style={{ fontWeight: '600', color: '#64748B' }}>New (No reviews yet)</span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <MapPin size={13} color="#0066CC" />
                <span>{shelter.address || 'Central District'}, {shelter.city || 'City'}</span>
              </div>
            </div>

            {/* Compact Highlights Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
              {shelter.providesPickup && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', backgroundColor: '#EFF6FF', color: '#1E40AF', borderRadius: '4px', fontSize: '11px', fontWeight: '600', border: '1px solid #DBEAFE' }}>
                  <Truck size={12} color="#0066CC" />
                  <span>Home Pickup Available</span>
                </div>
              )}
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', backgroundColor: '#F0FDF4', color: '#166534', borderRadius: '4px', fontSize: '11px', fontWeight: '600', border: '1px solid #DCFCE7' }}>
                <PawPrint size={12} color="#16A34A" />
                <span>{spacesAvailable} Spaces Available</span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', backgroundColor: '#F8FAFC', color: '#475569', borderRadius: '4px', fontSize: '11px', fontWeight: '600', border: '1px solid #E2E8F0' }}>
                <Clock size={12} color="#64748B" />
                <span>Rate: {pricePerDay} PKR/day</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Compact Booking & Chat Panel */}
        <div style={{ backgroundColor: '#F8FAFC', borderRadius: '8px', padding: '10px 14px', border: '1px solid #E2E8F0', textAlign: 'center' }}>
          <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748B', fontWeight: '700' }}>
            Starting Rate
          </div>
          <div style={{ fontSize: '18px', fontWeight: '800', color: '#0F172A', margin: '2px 0 8px 0' }}>
            {pricePerDay.toLocaleString()} <span style={{ fontSize: '11px', fontWeight: '600', color: '#64748B' }}>PKR/day</span>
          </div>
          <button 
            onClick={openBookingModal}
            disabled={spacesAvailable === 0}
            style={{ 
              width: '100%', 
              padding: '6px 12px', 
              backgroundColor: spacesAvailable > 0 ? '#0066CC' : '#94A3B8', 
              color: '#FFFFFF', 
              border: 'none', 
              borderRadius: '6px', 
              fontWeight: '700', 
              fontSize: '12px', 
              cursor: spacesAvailable > 0 ? 'pointer' : 'not-allowed',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <Calendar size={14} />
            <span>{spacesAvailable > 0 ? 'Book Shelter' : 'Fully Booked'}</span>
          </button>

          {/* CHAT WITH SHELTER PROVIDER BUTTON */}
          <button 
            type="button"
            onClick={() => {
              if (onOpenChat) {
                onOpenChat({
                  pet: null,
                  owner: {
                    _id: shelter.ownerId || shelter.userId || shelter.id || shelterId,
                    name: shelter.name,
                    role: 'shelter_provider',
                    phone: shelter.phone
                  }
                });
              } else if (shelter.phone) {
                window.location.href = `tel:${shelter.phone}`;
              } else {
                toast.info(`Opening chat with ${shelter.name}`);
              }
            }}
            style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              gap: '5px', 
              marginTop: '6px', 
              fontSize: '11px', 
              fontWeight: '600', 
              color: '#0066CC',
              backgroundColor: 'transparent',
              border: 'none',
              cursor: 'pointer',
              padding: '3px 6px',
              borderRadius: '4px'
            }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#EFF6FF'}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <MessageSquare size={13} color="#0066CC" />
            <span>Chat with Shelter</span>
          </button>
        </div>
      </div>

      {/* 7. ULTRA-COMPACT TWO-COLUMN CONTENT LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-3 items-start">
        
        {/* LEFT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          
          {/* About This Shelter */}
          <Card style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', boxShadow: 'none' }}>
            <CardHeader style={{ padding: '8px 14px', borderBottom: '1px solid #F1F5F9' }}>
              <CardTitle style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Info size={14} color="#0066CC" />
                <span>About This Shelter</span>
              </CardTitle>
            </CardHeader>
            <CardContent style={{ padding: '10px 14px' }}>
              <p style={{ fontSize: '12px', lineHeight: '1.4', color: '#475569', margin: 0 }}>
                {shelter.description || 'This shelter provides high-quality lodging, pet supervision, and temporary care for your pets with dedicated staff and clean facilities.'}
              </p>
            </CardContent>
          </Card>

          {/* 8. FACILITIES & AMENITIES */}
          <Card style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', boxShadow: 'none' }}>
            <CardHeader style={{ padding: '8px 14px', borderBottom: '1px solid #F1F5F9' }}>
              <CardTitle style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Building2 size={14} color="#0066CC" />
                <span>Facilities & Amenities</span>
              </CardTitle>
            </CardHeader>
            <CardContent style={{ padding: '10px 14px' }}>
              {shelter.facilities?.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {shelter.facilities.map((fac, idx) => (
                    <div 
                      key={idx}
                      style={{ 
                        display: 'inline-flex', 
                        alignItems: 'center', 
                        gap: '6px', 
                        padding: '4px 8px', 
                        backgroundColor: '#F8FAFC', 
                        borderRadius: '6px', 
                        border: '1px solid #E2E8F0',
                        fontSize: '11px',
                        fontWeight: '600',
                        color: '#334155'
                      }}
                    >
                      {getFacilityIcon(fac)}
                      <span>{fac}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>Standard lodging and pet amenities provided.</p>
              )}
            </CardContent>
          </Card>

          {/* Shelter Rules */}
          {shelter.rules?.length > 0 && (
            <Card style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', boxShadow: 'none' }}>
              <CardHeader style={{ padding: '8px 14px', borderBottom: '1px solid #F1F5F9' }}>
                <CardTitle style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={14} color="#0066CC" />
                  <span>Shelter Rules</span>
                </CardTitle>
              </CardHeader>
              <CardContent style={{ padding: '10px 14px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {shelter.rules.map((rule, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#475569' }}>
                      <Check size={13} color="#16A34A" style={{ flexShrink: 0 }} />
                      <span>{rule}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

        </div>

        {/* RIGHT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          
          {/* 9. CAPACITY SECTION */}
          <Card style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', boxShadow: 'none' }}>
            <CardHeader style={{ padding: '8px 14px', borderBottom: '1px solid #F1F5F9' }}>
              <CardTitle style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <PawPrint size={14} color="#0066CC" />
                <span>Shelter Capacity</span>
              </CardTitle>
            </CardHeader>
            <CardContent style={{ padding: '10px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: '20px', fontWeight: '800', color: spacesAvailable > 0 ? '#16A34A' : '#EF4444', lineHeight: 1 }}>
                {spacesAvailable} / {shelter.capacity || 10}
              </div>
              <p style={{ marginTop: '4px', marginBottom: '8px', fontSize: '11px', fontWeight: '600', color: '#64748B' }}>
                Spaces Available Currently
              </p>
              
              {/* Progress Indicator */}
              <div style={{ width: '100%', height: '6px', backgroundColor: '#F1F5F9', borderRadius: '3px', overflow: 'hidden' }}>
                <div 
                  style={{ 
                    height: '100%', 
                    width: `${Math.max(10, Math.min(100, (spacesAvailable / (shelter.capacity || 10)) * 100))}%`, 
                    backgroundColor: spacesAvailable > 2 ? '#16A34A' : (spacesAvailable > 0 ? '#F59E0B' : '#EF4444'),
                    borderRadius: '3px'
                  }} 
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '10px', color: '#94A3B8' }}>
                <span>Occupied: {shelter.occupiedSpaces || 0}</span>
                <span>Total: {shelter.capacity || 10}</span>
              </div>
            </CardContent>
          </Card>

          {/* 10. BOARDING SERVICES */}
          <Card style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', boxShadow: 'none' }}>
            <CardHeader style={{ padding: '8px 14px', borderBottom: '1px solid #F1F5F9' }}>
              <CardTitle style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Calendar size={14} color="#0066CC" />
                <span>Boarding Services</span>
              </CardTitle>
            </CardHeader>
            <CardContent style={{ padding: '6px 14px' }}>
              {shelter.services?.length > 0 ? (
                shelter.services.map((srv, idx) => (
                  <div key={srv.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: idx < shelter.services.length - 1 ? '1px solid #F1F5F9' : 'none' }}>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: '700', color: '#0F172A' }}>{srv.name}</div>
                      {srv.maxCapacity && (
                        <div style={{ fontSize: '10px', color: '#64748B' }}>Capacity: {srv.maxCapacity} pets</div>
                      )}
                    </div>
                    <div style={{ fontSize: '12px', fontWeight: '800', color: '#0066CC' }}>
                      {srv.dailyRate} PKR<span style={{ fontSize: '10px', fontWeight: '500', color: '#64748B' }}>/day</span>
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0' }}>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: '#334155' }}>Daily Boarding Rate</span>
                  <span style={{ fontSize: '12px', fontWeight: '800', color: '#0066CC' }}>{pricePerDay} PKR/day</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 11. PICKUP SERVICE */}
          <Card style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', boxShadow: 'none' }}>
            <CardHeader style={{ padding: '8px 14px', borderBottom: '1px solid #F1F5F9' }}>
              <CardTitle style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Truck size={14} color="#0066CC" />
                <span>Pickup Service</span>
              </CardTitle>
            </CardHeader>
            <CardContent style={{ padding: '10px 14px' }}>
              {shelter.providesPickup ? (
                <div style={{ fontSize: '11px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div><strong>Radius:</strong> Within {shelter.pickupRadius || 15} km</div>
                  <div><strong>Fee Type:</strong> {shelter.pickupFeeType || 'Flat Rate'}</div>
                  {shelter.pickupFee > 0 && (
                    <div><strong>Flat Fee:</strong> {shelter.pickupFee} PKR</div>
                  )}
                </div>
              ) : (
                <p style={{ fontSize: '11px', color: '#64748B', margin: 0 }}>Home pickup is not offered by this shelter.</p>
              )}
            </CardContent>
          </Card>

        </div>
      </div>

      {/* 12. COLLAPSIBLE CUSTOMER REVIEWS SECTION (WITH ACCORDION TOGGLE ARROW) */}
      <div style={{ marginTop: '12px' }}>
        <Card style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '10px', boxShadow: 'none' }}>
          <CardHeader 
            onClick={() => setIsReviewsOpen(!isReviewsOpen)}
            style={{ 
              padding: '10px 14px', 
              borderBottom: isReviewsOpen ? '1px solid #F1F5F9' : 'none', 
              display: 'flex', 
              flexDirection: 'row', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <CardTitle style={{ fontSize: '13px', fontWeight: '700', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MessageSquare size={14} color="#0066CC" />
              <span>Customer Reviews ({reviewsList.length})</span>
            </CardTitle>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {reviewsList.length > 0 && isReviewsOpen && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={(e) => e.stopPropagation()}>
                  <span style={{ fontSize: '11px', color: '#64748B' }}>Sort:</span>
                  <select 
                    value={reviewSort} 
                    onChange={(e) => setReviewSort(e.target.value)}
                    style={{ padding: '2px 6px', fontSize: '11px', border: '1px solid #CBD5E1', borderRadius: '4px', backgroundColor: '#FFFFFF', color: '#334155' }}
                  >
                    <option value="newest">Newest</option>
                    <option value="highest">Highest</option>
                  </select>
                </div>
              )}
              <div 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  width: '24px', 
                  height: '24px', 
                  borderRadius: '4px', 
                  backgroundColor: '#F8FAFC', 
                  border: '1px solid #E2E8F0' 
                }}
              >
                {isReviewsOpen ? <ChevronUp size={16} color="#0066CC" /> : <ChevronDown size={16} color="#0066CC" />}
              </div>
            </div>
          </CardHeader>
          
          {isReviewsOpen && (
            <CardContent style={{ padding: '12px 14px', maxHeight: '160px', overflowY: 'auto' }}>
              {reviewsList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '12px 0', color: '#64748B' }}>
                  <p style={{ fontSize: '12px', fontWeight: '600', margin: 0 }}>No reviews posted yet</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {sortedReviews.map((rev, idx) => {
                    const reviewerName = rev.user?.name || rev.userName || 'Pet Owner';
                    return (
                    <div 
                      key={rev.id || idx} 
                      style={{ 
                        paddingBottom: idx < sortedReviews.length - 1 ? '10px' : '0', 
                        borderBottom: idx < sortedReviews.length - 1 ? '1px solid #F1F5F9' : 'none' 
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div 
                            style={{ 
                              width: '28px', 
                              height: '28px', 
                              borderRadius: '50%', 
                              backgroundColor: '#EFF6FF', 
                              color: '#0066CC', 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'center', 
                              fontWeight: '700', 
                              fontSize: '11px',
                              border: '1px solid #DBEAFE'
                            }}
                          >
                            {reviewerName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontSize: '12px', fontWeight: '700', color: '#0F172A' }}>
                              {reviewerName}
                            </div>
                            <div style={{ fontSize: '10px', color: '#94A3B8' }}>
                              {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString() : 'Verified Stay'}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '2px' }}>
                          {[...Array(5)].map((_, i) => (
                            <Star 
                              key={i} 
                              size={12} 
                              fill={i < (rev.rating || 5) ? '#F59E0B' : 'none'} 
                              color={i < (rev.rating || 5) ? '#F59E0B' : '#CBD5E1'} 
                            />
                          ))}
                        </div>
                      </div>

                      <p style={{ fontSize: '12px', lineHeight: '1.4', color: '#475569', marginTop: '6px', marginBottom: '0' }}>
                        {rev.comment}
                      </p>

                      {rev.response && (
                        <div style={{ marginTop: '6px', padding: '6px 10px', backgroundColor: '#F8FAFC', borderLeft: '3px solid #0066CC', borderRadius: '4px', fontSize: '11px', color: '#334155' }}>
                          <strong style={{ color: '#0F172A' }}>Shelter Reply:</strong> {rev.response}
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          )}
        </Card>
      </div>

      {/* REDESIGNED 5-STEP BOARDING BOOKING MODAL */}
      {isBookOpen && createPortal(
        <div className="sb-modal-overlay" onClick={closeBookingModal}>
          <div className="sb-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="sb-booking-title">
            {/* Header */}
            <div className="sb-modal-header">
              <div className="sb-modal-header-left">
                <div className="sb-modal-header-icon">
                  <Calendar size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3 id="sb-booking-title" className="sb-modal-title">Request Boarding Stay</h3>
                  <p className="sb-modal-subtitle">{shelter.name} • {shelter.city || 'Pakistan'}</p>
                </div>
              </div>
              <button
                type="button"
                className="sb-modal-close-btn"
                onClick={closeBookingModal}
                aria-label="Close booking dialog"
              >
                <X size={16} />
              </button>
            </div>

            {bookingSuccessInfo ? (
              <>
                <div className="sb-modal-body">
                  <div className="sb-success-state">
                    <div className="sb-success-icon">
                      <CheckCircle2 size={30} />
                    </div>
                    <h4 className="sb-success-title">Boarding Request Submitted!</h4>
                    <p className="sb-success-desc">
                      Your boarding request for <strong>{bookingSuccessInfo.petName}</strong> at{' '}
                      <strong>{bookingSuccessInfo.shelterName}</strong> has been sent.{' '}
                      <strong>{bookingSuccessInfo.petName}</strong> is now marked as <strong>In Shelter</strong> and cannot be booked into another shelter until this stay ends.
                    </p>
                    <div className="sb-summary-card" style={{ textAlign: 'left', marginTop: '14px' }}>
                      <div className="sb-summary-rows">
                        <div className="sb-summary-row">
                          <span className="sb-summary-label">Stay Period</span>
                          <span className="sb-summary-value">
                            {formatReadableDate(bookingSuccessInfo.checkInDate)} → {formatReadableDate(bookingSuccessInfo.checkOutDate)}
                          </span>
                        </div>
                        <div className="sb-summary-row">
                          <span className="sb-summary-label">Duration</span>
                          <span className="sb-summary-value">
                            {bookingSuccessInfo.days} {bookingSuccessInfo.days === 1 ? 'Night' : 'Nights'}
                          </span>
                        </div>
                        <div className="sb-summary-row">
                          <span className="sb-summary-label">Pet Status</span>
                          <span className="sb-pet-status-tag in-shelter" style={{ marginTop: 0 }}>In Shelter</span>
                        </div>
                      </div>
                      <div className="sb-summary-total-row">
                        <span className="sb-summary-total-label">Total Estimate</span>
                        <span className="sb-summary-total-value">{Number(bookingSuccessInfo.totalAmount || 0).toLocaleString()} PKR</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="sb-modal-footer">
                  <div className="sb-footer-right">
                    {onTrackStays && (
                      <button
                        type="button"
                        className="sb-btn-secondary"
                        onClick={() => {
                          closeBookingModal();
                          onTrackStays();
                        }}
                      >
                        <PawPrint size={14} />
                        <span>Track Sheltered Pet</span>
                      </button>
                    )}
                    <button type="button" className="sb-btn-primary" onClick={closeBookingModal}>
                      Done
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Stepper Navigation */}
                <div className="sb-stepper-header">
                  <div className="sb-steps-row">
                    {[
                      { num: 1, label: 'Pet' },
                      { num: 2, label: 'Service' },
                      { num: 3, label: 'Dates' },
                      { num: 4, label: 'Pickup' },
                      { num: 5, label: 'Review' }
                    ].map((st) => {
                      const isDone = bookStep > st.num;
                      const isActive = bookStep === st.num;
                      return (
                        <button
                          key={st.num}
                          type="button"
                          className={`sb-step-pill ${isActive ? 'active' : ''} ${isDone ? 'done clickable' : ''}`}
                          onClick={() => {
                            if (isDone) {
                              setBookingError('');
                              setBookStep(st.num);
                            }
                          }}
                        >
                          <span className="sb-step-num">
                            {isDone ? <Check size={11} /> : st.num}
                          </span>
                          <span className="sb-step-label-text">{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="sb-progress-track">
                    <div className="sb-progress-fill" style={{ width: `${(bookStep / 5) * 100}%` }} />
                  </div>
                </div>

                {/* Step Content */}
                <div className="sb-modal-body">
                  {bookingError && (
                    <div className="sb-inline-error" role="alert">
                      <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                      <span>{bookingError}</span>
                    </div>
                  )}

                  {/* STEP 1: SELECT PET */}
                  {bookStep === 1 && (
                    <div>
                      <h4 className="sb-step-heading">Select Your Pet</h4>
                      <p className="sb-step-desc">
                        Choose which companion will stay at this shelter. A pet can only be booked into one shelter at a time.
                      </p>

                      {userPets.length === 0 ? (
                        <div className="sb-inline-warning" style={{ marginTop: 0 }}>
                          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                          <span>No registered pets found. Please add a pet profile under My Pets before booking a shelter.</span>
                        </div>
                      ) : (
                        <>
                          <div className="sb-pet-grid">
                            {userPets.map((p) => {
                              const pid = String(p._id || p.id);
                              const lockedInShelter = isPetInShelter(p);
                              const activeBooking = activeBookingByPetId.get(pid);
                              const isSelected = !lockedInShelter && String(selectedPetId) === pid;

                              return (
                                <button
                                  key={pid}
                                  type="button"
                                  disabled={lockedInShelter}
                                  className={`sb-pet-card ${isSelected ? 'selected' : ''} ${lockedInShelter ? 'disabled' : ''}`}
                                  onClick={() => {
                                    if (!lockedInShelter) {
                                      setBookingError('');
                                      setSelectedPetId(pid);
                                    }
                                  }}
                                >
                                  <img
                                    src={p.image || 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=150'}
                                    alt={p.name}
                                    className="sb-pet-avatar"
                                  />
                                  <div className="sb-pet-info">
                                    <div className="sb-pet-name-row">
                                      <span className="sb-pet-name">{p.name}</span>
                                    </div>
                                    <div className="sb-pet-breed">{p.breed || p.species || 'Companion'}</div>
                                    {lockedInShelter ? (
                                      <span className="sb-pet-status-tag in-shelter">
                                        <Lock size={10} />
                                        <span>
                                          {activeBooking?.shelterName
                                            ? `In Shelter • ${activeBooking.shelterName}`
                                            : 'In Shelter'}
                                        </span>
                                      </span>
                                    ) : (
                                      <span className="sb-pet-status-tag available">
                                        <Check size={10} />
                                        <span>Available</span>
                                      </span>
                                    )}
                                  </div>
                                  <span className="sb-pet-radio">
                                    {lockedInShelter ? <Lock size={11} /> : isSelected ? <Check size={12} /> : null}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {availablePets.length === 0 && (
                            <div className="sb-inline-warning">
                              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                              <span>
                                All of your registered pets are currently in a shelter. One pet can only stay in one shelter at a time until its stay is completed or cancelled.
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* STEP 2: SELECT SERVICE */}
                  {bookStep === 2 && (
                    <div>
                      <h4 className="sb-step-heading">Select Lodging Service</h4>
                      <p className="sb-step-desc">
                        Pick the boarding package that best matches your companion's stay requirements.
                      </p>

                      <div className="sb-service-list">
                        {serviceOptions.map((srv) => {
                          const isSelected = String(service.id) === String(srv.id);
                          return (
                            <button
                              key={srv.id}
                              type="button"
                              className={`sb-service-card ${isSelected ? 'selected' : ''}`}
                              onClick={() => {
                                setBookingError('');
                                setSelectedServiceId(srv.id);
                              }}
                            >
                              <div className="sb-service-left">
                                <span className="sb-pet-radio" style={{ marginTop: '2px' }}>
                                  {isSelected ? <Check size={12} /> : null}
                                </span>
                                <div>
                                  <div className="sb-service-name">{srv.name}</div>
                                  <div className="sb-service-desc">
                                    {srv.description || 'Comfortable daily lodging with attentive care and supervision.'}
                                  </div>
                                </div>
                              </div>
                              <div className="sb-service-rate">
                                <div className="sb-service-price">{Number(srv.dailyRate || pricePerDay).toLocaleString()} PKR</div>
                                <div className="sb-service-unit">per night</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* STEP 3: SELECT STAY DATES */}
                  {bookStep === 3 && (
                    <div>
                      <h4 className="sb-step-heading">Select Stay Dates</h4>
                      <p className="sb-step-desc">
                        Choose check-in and check-out dates or pick a quick duration below.
                      </p>

                      <div className="sb-presets-row">
                        <span className="sb-presets-label">Quick Stay:</span>
                        {[
                          { label: '1 Night', count: 1 },
                          { label: '2 Nights', count: 2 },
                          { label: '3 Nights', count: 3 },
                          { label: '5 Nights', count: 5 },
                          { label: '1 Week', count: 7 }
                        ].map((preset) => (
                          <button
                            key={preset.count}
                            type="button"
                            className={`sb-preset-chip ${hasValidDateRange && days === preset.count ? 'active' : ''}`}
                            onClick={() => applyDurationPreset(preset.count)}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <div className="sb-date-grid">
                        <div className="sb-date-card">
                          <label htmlFor="sb-checkin-input" className="sb-date-label">
                            <Calendar size={13} color="#0066CC" />
                            <span>Check-In Date</span>
                          </label>
                          <input
                            id="sb-checkin-input"
                            type="date"
                            className="sb-date-input"
                            min={todayStr}
                            value={checkInDate}
                            onChange={(e) => handleCheckInChange(e.target.value)}
                          />
                          <div className="sb-date-readable">{formatReadableDate(checkInDate)}</div>
                        </div>

                        <div className="sb-date-card">
                          <label htmlFor="sb-checkout-input" className="sb-date-label">
                            <Calendar size={13} color="#0066CC" />
                            <span>Check-Out Date</span>
                          </label>
                          <input
                            id="sb-checkout-input"
                            type="date"
                            className="sb-date-input"
                            min={minCheckOutDate}
                            value={checkOutDate}
                            onChange={(e) => handleCheckOutChange(e.target.value)}
                          />
                          <div className="sb-date-readable">{formatReadableDate(checkOutDate)}</div>
                        </div>
                      </div>

                      {hasValidDateRange && (
                        <div className="sb-date-summary-strip">
                          <div className="sb-date-summary-left">
                            <span className="sb-nights-badge">
                              {days} {days === 1 ? 'Night' : 'Nights'}
                            </span>
                            <span className="sb-date-range-text">
                              {pricePerDay.toLocaleString()} PKR × {days} {days === 1 ? 'night' : 'nights'}
                            </span>
                          </div>
                          <span className="sb-date-est-cost">{lodgingSubtotal.toLocaleString()} PKR</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* STEP 4: PICKUP & CARE REQUIREMENTS */}
                  {bookStep === 4 && (
                    <div>
                      <h4 className="sb-step-heading">Pickup & Care Requirements</h4>
                      <p className="sb-step-desc">
                        Configure transport preferences and add any feeding, allergy, or medical notes.
                      </p>

                      {shelter.providesPickup ? (
                        <>
                          <div className="sb-pickup-grid">
                            {[
                              { value: 'No Pickup', label: 'Self Drop-off', sub: 'No pickup fee' },
                              { value: 'Home Pickup', label: 'Home Pickup', sub: flatPickupFee > 0 ? `+${flatPickupFee.toLocaleString()} PKR` : 'Free pickup' },
                              { value: 'Home Drop-off', label: 'Home Drop-off', sub: flatPickupFee > 0 ? `+${flatPickupFee.toLocaleString()} PKR` : 'Free drop-off' },
                              { value: 'Both', label: 'Pickup & Drop-off', sub: flatPickupFee > 0 ? `+${flatPickupFee.toLocaleString()} PKR` : 'Free round trip' }
                            ].map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                className={`sb-pickup-card ${pickupOption === opt.value ? 'selected' : ''}`}
                                onClick={() => {
                                  setBookingError('');
                                  setPickupOption(opt.value);
                                }}
                              >
                                <span className="sb-pickup-title">
                                  <Truck size={13} color={pickupOption === opt.value ? '#0066CC' : '#64748B'} />
                                  <span>{opt.label}</span>
                                </span>
                                <span className="sb-pickup-sub">{opt.sub}</span>
                              </button>
                            ))}
                          </div>

                          {pickupOption !== 'No Pickup' && (
                            <div className="sb-field-group">
                              <label htmlFor="sb-pickup-address" className="sb-field-label">
                                <MapPin size={13} color="#0066CC" />
                                <span>Pickup / Drop-off Address</span>
                              </label>
                              <input
                                id="sb-pickup-address"
                                type="text"
                                className="sb-text-input"
                                value={pickupAddress}
                                onChange={(e) => setPickupAddress(e.target.value)}
                                placeholder="House #, Street, Area, City"
                              />
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="sb-inline-info" style={{ marginTop: 0 }}>
                          <Info size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                          <span>This shelter offers self drop-off at {shelter.address || 'its registered address'}.</span>
                        </div>
                      )}

                      <div className="sb-field-group">
                        <label htmlFor="sb-care-notes" className="sb-field-label">
                          <Heart size={13} color="#0066CC" />
                          <span>Special Instructions / Diet / Medication (Optional)</span>
                        </label>
                        <textarea
                          id="sb-care-notes"
                          className="sb-textarea"
                          value={specialInstructions}
                          onChange={(e) => setSpecialInstructions(e.target.value)}
                          placeholder="Feeding times, favourite food, allergies, medication dosage, or behaviour tips..."
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 5: STAY SUMMARY & CONFIRM */}
                  {bookStep === 5 && (
                    <div>
                      <h4 className="sb-step-heading">Review & Confirm Booking</h4>
                      <p className="sb-step-desc">
                        Double-check your boarding details before sending the request to {shelter.name}.
                      </p>

                      <div className="sb-summary-card">
                        {selectedPet && (
                          <div className="sb-summary-pet-bar">
                            <div className="sb-summary-pet-left">
                              <img
                                src={selectedPet.image || 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=150'}
                                alt={selectedPet.name}
                                className="sb-summary-pet-img"
                              />
                              <div>
                                <div className="sb-pet-name">{selectedPet.name}</div>
                                <div className="sb-pet-breed">{selectedPet.breed} • {selectedPet.species}</div>
                              </div>
                            </div>
                            <span className="sb-pet-status-tag in-shelter" style={{ marginTop: 0 }}>
                              Status → In Shelter
                            </span>
                          </div>
                        )}

                        <div className="sb-summary-rows">
                          <div className="sb-summary-row">
                            <span className="sb-summary-label">Service</span>
                            <span className="sb-summary-value">{service.name}</span>
                          </div>
                          <div className="sb-summary-row">
                            <span className="sb-summary-label">Check-In</span>
                            <span className="sb-summary-value">{formatReadableDate(checkInDate)}</span>
                          </div>
                          <div className="sb-summary-row">
                            <span className="sb-summary-label">Check-Out</span>
                            <span className="sb-summary-value">{formatReadableDate(checkOutDate)}</span>
                          </div>
                          <div className="sb-summary-row">
                            <span className="sb-summary-label">Lodging ({days} {days === 1 ? 'Night' : 'Nights'} × {pricePerDay.toLocaleString()} PKR)</span>
                            <span className="sb-summary-value">{lodgingSubtotal.toLocaleString()} PKR</span>
                          </div>
                          <div className="sb-summary-row">
                            <span className="sb-summary-label">Pickup ({pickupOption})</span>
                            <span className="sb-summary-value">{appliedPickupFee > 0 ? `${appliedPickupFee.toLocaleString()} PKR` : 'Free / None'}</span>
                          </div>
                          {specialInstructions.trim() && (
                            <div className="sb-summary-row" style={{ alignItems: 'flex-start' }}>
                              <span className="sb-summary-label">Care Notes</span>
                              <span className="sb-summary-value" style={{ maxWidth: '62%' }}>{specialInstructions.trim()}</span>
                            </div>
                          )}
                        </div>

                        <div className="sb-summary-total-row">
                          <span className="sb-summary-total-label">Total Estimated Cost</span>
                          <span className="sb-summary-total-value">{totalAmount.toLocaleString()} PKR</span>
                        </div>
                      </div>

                      <div className="sb-field-group" style={{ marginTop: '14px' }}>
                        <span className="sb-field-label">Select Payment Method</span>
                        <div className="sb-pickup-grid" style={{ marginBottom: 0 }}>
                          <button
                            type="button"
                            className={`sb-pickup-card ${paymentMethod === 'Cash at Shelter' ? 'selected' : ''}`}
                            onClick={() => setPaymentMethod('Cash at Shelter')}
                          >
                            <span className="sb-pickup-title">
                              <Banknote size={14} color={paymentMethod === 'Cash at Shelter' ? '#0066CC' : '#64748B'} />
                              <span>Cash at Shelter</span>
                            </span>
                            <span className="sb-pickup-sub">Pay on drop-off or pickup</span>
                          </button>

                          <button
                            type="button"
                            className={`sb-pickup-card ${paymentMethod === 'Safepay' ? 'selected' : ''}`}
                            onClick={() => setPaymentMethod('Safepay')}
                          >
                            <span className="sb-pickup-title">
                              <CreditCard size={14} color={paymentMethod === 'Safepay' ? '#0066CC' : '#64748B'} />
                              <span>Online Card Payment</span>
                            </span>
                            <span className="sb-pickup-sub">Visa / Mastercard • Powered by Stripe</span>
                          </button>
                        </div>
                      </div>

                      <div className="sb-inline-info">
                        <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
                        <span>
                          Once booked, <strong>{selectedPet?.name || 'your pet'}</strong> will show as <strong>In Shelter</strong> (not Active) and cannot be booked into another shelter until this stay is completed or cancelled.
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="sb-modal-footer">
                  {bookStep > 1 ? (
                    <button
                      type="button"
                      className="sb-btn-secondary"
                      onClick={() => {
                        setBookingError('');
                        setBookStep(bookStep - 1);
                      }}
                      disabled={submitting}
                    >
                      <ArrowLeft size={14} />
                      <span>Back</span>
                    </button>
                  ) : (
                    <button type="button" className="sb-btn-secondary" onClick={closeBookingModal}>
                      Cancel
                    </button>
                  )}

                  <div className="sb-footer-right">
                    {bookStep < 5 && (
                      <span className="sb-footer-est">
                        Est. <strong>{totalAmount.toLocaleString()} PKR</strong>
                      </span>
                    )}
                    {bookStep < 5 ? (
                      <button
                        type="button"
                        className="sb-btn-primary"
                        onClick={handleNextStep}
                        disabled={bookStep === 1 && availablePets.length === 0}
                      >
                        <span>Next</span>
                        <ChevronRight size={15} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="sb-btn-primary"
                        onClick={handleCreateBooking}
                        disabled={submitting}
                      >
                        <Check size={15} />
                        <span>{submitting ? 'Submitting...' : 'Confirm Booking Request'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
