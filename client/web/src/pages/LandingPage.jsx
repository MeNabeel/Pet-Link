import React, { useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  PawPrint,
  Building2,
  Utensils,
  MapPin,
  Check,
  ShieldCheck,
  Navigation,
  MessageSquare,
  Plus,
  CreditCard,
  Banknote,
  Syringe
} from 'lucide-react';
import './LandingPage.css';

const DECK_CARDS = [
  {
    id: 'snowy',
    name: 'Snowy',
    sub: 'Persian Cat • DHA Lahore',
    tag: 'In Shelter',
    tagClass: 'amber',
    img: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=640&q=80'
  },
  {
    id: 'bruno',
    name: 'Bruno',
    sub: 'Golden Retriever • Gulberg',
    tag: 'Vaccinated',
    tagClass: 'green',
    img: 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&w=640&q=80'
  },
  {
    id: 'milo',
    name: 'Milo',
    sub: 'Vet Checkup • 2.0 km away',
    tag: 'Live GPS',
    tagClass: 'blue',
    img: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&w=640&q=80'
  }
];

const STORY_CHAPTERS = [
  {
    id: 'boarding',
    num: '01 / BOARDING',
    title: 'One pet. One verified shelter.',
    desc: 'Select your pet, choose dates with instant PKR pricing, and lock their status to In Shelter automatically so double-booking is impossible.'
  },
  {
    id: 'transit',
    num: '02 / ON THE ROAD',
    title: 'Follow every kilometer of pickup.',
    desc: 'See your assigned driver, vehicle number, live road checkpoint, and ETA as your pet travels from home to the shelter.'
  },
  {
    id: 'care',
    num: '03 / DAILY CARE',
    title: 'Know what they ate and how they feel.',
    desc: 'Shelter providers log every meal, walk, mood update, and kennel photo straight to your live care feed.'
  },
  {
    id: 'vets',
    num: '04 / NEARBY VETS',
    title: 'Red-pin clinics around your live GPS.',
    desc: 'Hover over verified red pins on the map to inspect hours, distance, one-tap directions, and real Google Reviews.'
  }
];

const DEMO_CLINICS = [
  { id: 'uvas', name: 'UVAS Pet Hospital', dist: '2.0 km', road: 'Sheikh Abdul Qadir Jillani Rd', hours: 'Open 24/7', x: '28%', y: '38%' },
  { id: 'gulberg', name: 'Gulberg Pet Wellness', dist: '4.2 km', road: 'Block K, Gulberg 2, Lahore', hours: '09:00 – 22:00', x: '62%', y: '30%' },
  { id: 'dha', name: 'DHA Veterinary Care', dist: '6.1 km', road: 'Phase 5 Commercial, Lahore', hours: '10:00 – 21:00', x: '72%', y: '68%' }
];

const MOSAIC_MAP_SPOTS = [
  { id: 'm1', kind: 'vet', name: 'UVAS Pet Hospital', area: 'Outfall Rd, Lahore', badge: '2.0 km • 24/7 Vet', x: '24%', y: '34%' },
  { id: 'm2', kind: 'shelter', name: 'Paw Pet Shelter', area: 'DHA Phase 5, Lahore', badge: '1,000 PKR/night • Pickup', x: '73%', y: '64%' },
  { id: 'm3', kind: 'vet', name: 'Gulberg Pet Wellness', area: 'Block K, Gulberg 2', badge: '4.2 km • Verified Vet', x: '56%', y: '28%' },
  { id: 'm4', kind: 'shelter', name: 'Happy Paws Boarding', area: 'Model Town, Lahore', badge: '1,200 PKR/night • Live Logs', x: '38%', y: '70%' }
];

export default function LandingPage({ onNavigateToLogin, onNavigateToSignup }) {
  const scrollRef = useRef(null);
  const [heroRole, setHeroRole] = useState('user');
  const [focusedCard, setFocusedCard] = useState(1);
  const [activeChapter, setActiveChapter] = useState('boarding');

  // Interactive Playground states inside the sticky app stage
  const [simBooked, setSimBooked] = useState(false);
  const [simPickupStage, setSimPickupStage] = useState(2); // 0..4
  const [simMeals, setSimMeals] = useState([
    { id: 1, title: 'Morning Meal Served', detail: 'Boiled chicken, kibble & fresh water', time: '09:15 AM' }
  ]);
  const [selectedPin, setSelectedPin] = useState(DEMO_CLINICS[0]);
  const [activeMapSpot, setActiveMapSpot] = useState(MOSAIC_MAP_SPOTS[0]);
  const [demoPayMethod, setDemoPayMethod] = useState('safepay');
  const [expandedSplit, setExpandedSplit] = useState('parent');

  const { scrollYProgress } = useScroll({ container: scrollRef });
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 130, damping: 24, restDelta: 0.001 });

  // Scroll-scrubbed photo deck spread choreography
  const leftCardX = useTransform(scrollYProgress, [0, 0.22], [-56, -124]);
  const leftCardRotate = useTransform(scrollYProgress, [0, 0.22], [-8, -14]);
  const rightCardX = useTransform(scrollYProgress, [0, 0.22], [56, 124]);
  const rightCardRotate = useTransform(scrollYProgress, [0, 0.22], [8, 14]);
  const centerCardY = useTransform(scrollYProgress, [0, 0.22], [0, -26]);

  const scrollTo = (id) => {
    const root = scrollRef.current;
    const el = document.getElementById(id);
    if (root && el) {
      root.scrollTo({ top: Math.max(0, el.offsetTop - 84), behavior: 'smooth' });
    }
  };

  const handleAddSampleMeal = () => {
    const samples = [
      { title: 'Afternoon Play & Hydration', detail: '20 mins in shaded play yard + cool water', time: '01:40 PM' },
      { title: 'Evening Dinner Served', detail: 'Warm salmon gravy + dental chew', time: '06:30 PM' },
      { title: 'Night Kennel Check-In', detail: 'Resting calmly in Indoor Suite #3', time: '09:45 PM' }
    ];
    const next = samples[(simMeals.length - 1) % samples.length];
    setSimMeals(prev => [{ id: Date.now(), ...next }, ...prev].slice(0, 3));
  };

  const pickupLabels = ['Scheduled', 'Dispatched', 'On the Road', 'Picked Up', 'Arrived'];
  const pickupNotes = [
    'Pickup scheduled for 4:00 PM at owner address.',
    'Driver Ali Raza (Suzuki Van LEA-4521) dispatched.',
    'Crossing Liberty Chowk — ETA 10 mins.',
    'Snowy safely loaded in ventilated pet carrier.',
    'Arrived safely at Paw Pet Shelter, Suite #3.'
  ];

  return (
    <div className="plx-root" ref={scrollRef}>
      <motion.div className="plx-progress-line" style={{ scaleX: smoothProgress }} />

      {/* FLOATING PILL NAVBAR */}
      <div className="plx-nav-wrap">
        <header className="plx-nav">
          <button
            type="button"
            className="plx-brand"
            onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <img
              src="/logo/logo.jpeg"
              alt="PetLink"
              className="plx-brand-img"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/logo/logo.png';
              }}
            />
            <span className="plx-brand-text">PetLink</span>
          </button>

          <nav className="plx-nav-chapters" aria-label="Primary sections">
            <button type="button" className="plx-nav-btn" onClick={() => scrollTo('story')}>Live Experience</button>
            <button type="button" className="plx-nav-btn" onClick={() => scrollTo('ecosystem')}>Ecosystem</button>
            <button type="button" className="plx-nav-btn" onClick={() => scrollTo('paths')}>For Shelters</button>
          </nav>

          <div className="plx-nav-actions">
            <button type="button" className="plx-btn-text" onClick={onNavigateToLogin}>
              Sign In
            </button>
            <button type="button" className="plx-btn-ink" onClick={() => onNavigateToSignup(heroRole)}>
              <span>Get Started</span>
              <ArrowUpRight size={15} />
            </button>
          </div>
        </header>
      </div>

      {/* SECTION 1: KINETIC EDITORIAL HERO + INTERACTIVE PHOTO FAN */}
      <section className="plx-hero">
        <div className="plx-container">
          <div className="plx-hero-grid">
            <div>
              <motion.div
                className="plx-hero-kicker"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
              >
                <span className="plx-live-pulse" />
                <span>Built for Pakistan's Pet Parents & Boarding Shelters</span>
              </motion.div>

              <h1 className="plx-hero-h1">
                <span className="plx-line-mask">
                  <motion.span
                    style={{ display: 'block' }}
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  >
                    Care that follows
                  </motion.span>
                </span>
                <span className="plx-line-mask">
                  <motion.span
                    style={{ display: 'block' }}
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  >
                    every{' '}
                    <span className="plx-underline-word">
                      paw step.
                      <svg className="plx-underline-svg" viewBox="0 0 220 12" fill="none">
                        <motion.path
                          d="M2 8.5C58 2.5 154 2 218 8"
                          stroke="#EAB308"
                          strokeWidth="4"
                          strokeLinecap="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.85, delay: 0.45, ease: 'easeOut' }}
                        />
                      </svg>
                    </span>
                  </motion.span>
                </span>
              </h1>

              <motion.p
                className="plx-hero-lead"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
              >
                Book verified boarding shelters with live meal and road-pickup tracking, find nearby vets on a live red-pin map, adopt safely, and order essentials with Safepay or COD.
              </motion.p>

              <motion.div
                className="plx-hero-ctas"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.28 }}
              >
                <button
                  type="button"
                  className="plx-btn-blue"
                  onClick={() => onNavigateToSignup(heroRole)}
                >
                  <span>{heroRole === 'user' ? 'Start as Pet Parent' : 'Register Your Shelter'}</span>
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  className="plx-btn-outline"
                  onClick={() => scrollTo('story')}
                >
                  Try Live Demo Below
                </button>
              </motion.div>

              {/* Interactive Role Switcher with Framer Motion layoutId */}
              <div>
                <div className="plx-role-toggle" role="tablist" aria-label="Choose role preview">
                  {[
                    { id: 'user', label: 'Pet Parent' },
                    { id: 'shelter_provider', label: 'Shelter Provider' }
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      role="tab"
                      aria-selected={heroRole === r.id}
                      className={`plx-role-pill-btn ${heroRole === r.id ? 'active' : ''}`}
                      onClick={() => setHeroRole(r.id)}
                    >
                      {heroRole === r.id && (
                        <motion.span
                          layoutId="plxRoleHighlight"
                          className="plx-role-pill-bg"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        />
                      )}
                      {r.label}
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={heroRole}
                    className="plx-role-note"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    {heroRole === 'user'
                      ? 'Track vaccines, shelter meals, live pickup checkpoints, and vet clinics in one dashboard.'
                      : 'Manage capacity, publish services, log daily pet meals & road pickups, and earn real ratings.'}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Right: Scroll-Spreading Interactive Real-Photo Deck */}
            <div className="plx-deck-stage" aria-label="Interactive pet showcase">
              {DECK_CARDS.map((card, index) => {
                const isCenter = index === 1;
                const isLeft = index === 0;
                const isFocused = focusedCard === index;
                const zIndex = isFocused ? 5 : isCenter ? 3 : 2;

                return (
                  <motion.div
                    key={card.id}
                    className="plx-photo-card"
                    style={{
                      zIndex,
                      x: isLeft ? leftCardX : !isCenter ? rightCardX : 0,
                      rotate: isLeft ? leftCardRotate : !isCenter ? rightCardRotate : 0,
                      y: isCenter ? centerCardY : 16
                    }}
                    initial={{ opacity: 0, scale: 0.9, y: 40 }}
                    animate={{
                      opacity: 1,
                      scale: isFocused ? 1.05 : 0.96,
                      y: isFocused ? -12 : isCenter ? 0 : 18
                    }}
                    whileHover={{ scale: 1.07, y: -16 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                    onMouseEnter={() => setFocusedCard(index)}
                    onClick={() => setFocusedCard(index)}
                  >
                    <img src={card.img} alt={card.name} />
                    <div className="plx-photo-caption">
                      <div>
                        <div className="plx-photo-name">{card.name}</div>
                        <div className="plx-photo-sub">{card.sub}</div>
                      </div>
                      <span className={`plx-photo-tag ${card.tagClass}`}>{card.tag}</span>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: INTERACTIVE STICKY "A DAY IN PETLINK" SIMULATOR */}
      <section id="story" className="plx-story-section">
        <div className="plx-container">
          <motion.div
            className="plx-story-header"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
          >
            <span className="plx-eyebrow-num">Interactive Walkthrough</span>
            <h2 className="plx-h2">Don’t just read about PetLink—try how it feels.</h2>
            <p className="plx-sub">
              Click any chapter on the left and interact directly with the live simulator on the right.
            </p>
          </motion.div>

          <div className="plx-story-grid">
            {/* Left Chapter Cards */}
            <div className="plx-chapters-col">
              {STORY_CHAPTERS.map((ch) => {
                const isActive = activeChapter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={`plx-chapter-card ${isActive ? 'active' : ''}`}
                    onClick={() => setActiveChapter(ch.id)}
                  >
                    <div className="plx-chapter-top">
                      <span className="plx-chapter-num">{ch.num}</span>
                      <ArrowRight size={15} color={isActive ? '#0066CC' : '#94A3B8'} />
                    </div>
                    <h3>{ch.title}</h3>
                    <p>{ch.desc}</p>
                  </button>
                );
              })}
            </div>

            {/* Right Sticky Interactive Stage */}
            <div className="plx-sticky-stage">
              <div className="plx-stage-topbar">
                <div className="plx-window-dots">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="plx-stage-pill">Interactive Preview</span>
              </div>

              <AnimatePresence mode="wait">
                {/* CHAPTER 1: INTERACTIVE BOOKING LOCK */}
                {activeChapter === 'boarding' && (
                  <motion.div
                    key="boarding"
                    className="plx-stage-body"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ duration: 0.24 }}
                  >
                    <div className="plx-sim-surface">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ width: '42px', height: '42px', borderRadius: '11px', background: 'rgba(0,102,204,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#60A5FA' }}>
                            <PawPrint size={20} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: '15px' }}>Snowy (Persian)</div>
                            <div style={{ fontSize: '12px', color: '#94A3B8' }}>Paw Pet Shelter • 3 Nights • 3,000 PKR</div>
                          </div>
                        </div>
                        <motion.span
                          key={simBooked ? 'in' : 'act'}
                          initial={{ scale: 0.85, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: 800,
                            background: simBooked ? '#FEF3C7' : '#DCFCE7',
                            color: simBooked ? '#B45309' : '#15803D'
                          }}
                        >
                          {simBooked ? 'IN SHELTER' : 'ACTIVE'}
                        </motion.span>
                      </div>

                      <p style={{ margin: '0 0 14px 0', fontSize: '13px', color: '#CBD5E1', lineHeight: 1.55 }}>
                        {simBooked
                          ? 'Snowy is now locked into Paw Pet Shelter. No other shelter can double-book Snowy until this stay ends or is cancelled.'
                          : 'Click below to simulate confirming a shelter stay and watch PetLink protect your pet from double-booking.'}
                      </p>

                      <button
                        type="button"
                        className="plx-sim-btn"
                        onClick={() => setSimBooked(prev => !prev)}
                      >
                        <Building2 size={14} />
                        <span>{simBooked ? 'Simulate Stay Completed (Restore Active)' : 'Simulate Confirm Booking'}</span>
                      </button>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#94A3B8' }}>
                      <span>One pet • One shelter at a time</span>
                      <span>Cash at Shelter or Safepay Online</span>
                    </div>
                  </motion.div>
                )}

                {/* CHAPTER 2: ANIMATED SVG ROAD PICKUP TRACKER */}
                {activeChapter === 'transit' && (
                  <motion.div
                    key="transit"
                    className="plx-stage-body"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ duration: 0.24 }}
                  >
                    <div>
                      <div className="plx-road-canvas">
                        <svg viewBox="0 0 420 120" width="100%" height="100%" fill="none">
                          <path
                            d="M 24 90 C 110 20, 210 110, 396 34"
                            stroke="rgba(148,163,184,0.28)"
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeDasharray="8 8"
                          />
                          <motion.path
                            d="M 24 90 C 110 20, 210 110, 396 34"
                            stroke="#38BDF8"
                            strokeWidth="6"
                            strokeLinecap="round"
                            animate={{ pathLength: (simPickupStage + 1) / 5 }}
                            transition={{ duration: 0.5, ease: 'easeOut' }}
                          />
                          <circle cx="24" cy="90" r="7" fill="#16A34A" stroke="#FFFFFF" strokeWidth="2" />
                          <circle cx="396" cy="34" r="7" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2" />
                        </svg>
                        <div style={{ position: 'absolute', left: '14px', bottom: '8px', fontSize: '11px', fontWeight: 700, color: '#86EFAC' }}>Home Pickup</div>
                        <div style={{ position: 'absolute', right: '14px', top: '8px', fontSize: '11px', fontWeight: 700, color: '#FCD34D' }}>Shelter</div>
                      </div>

                      <div className="plx-sim-surface" style={{ marginTop: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                          <span style={{ fontSize: '13.5px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <Navigation size={14} color="#38BDF8" />
                            Stage: {pickupLabels[simPickupStage]}
                          </span>
                          <span style={{ fontSize: '11.5px', color: '#7DD3FC', fontWeight: 700 }}>
                            Step {simPickupStage + 1} / 5
                          </span>
                        </div>
                        <p style={{ margin: '0 0 12px 0', fontSize: '12.5px', color: '#CBD5E1' }}>
                          {pickupNotes[simPickupStage]}
                        </p>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {pickupLabels.map((lbl, idx) => (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => setSimPickupStage(idx)}
                              style={{
                                padding: '5px 10px',
                                borderRadius: '8px',
                                border: '1px solid',
                                borderColor: simPickupStage === idx ? '#38BDF8' : 'rgba(255,255,255,0.16)',
                                background: simPickupStage === idx ? 'rgba(56,189,248,0.22)' : 'transparent',
                                color: '#FFFFFF',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              {idx + 1}. {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* CHAPTER 3: INTERACTIVE MEAL & CARE FEED */}
                {activeChapter === 'care' && (
                  <motion.div
                    key="care"
                    className="plx-stage-body"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ duration: 0.24 }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#CBD5E1' }}>Snowy’s Live Shelter Feed</span>
                        <button type="button" className="plx-sim-btn" style={{ padding: '6px 12px', fontSize: '11.5px' }} onClick={handleAddSampleMeal}>
                          <Plus size={13} />
                          <span>Log Care Update</span>
                        </button>
                      </div>

                      <AnimatePresence initial={false}>
                        {simMeals.map((m) => (
                          <motion.div
                            key={m.id}
                            layout
                            initial={{ opacity: 0, y: -12, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="plx-sim-surface"
                            style={{ padding: '12px 14px', display: 'flex', alignItems: 'flex-start', gap: '10px' }}
                          >
                            <div style={{ width: '32px', height: '32px', borderRadius: '9px', background: 'rgba(234,88,12,0.2)', color: '#FB923C', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <Utensils size={15} />
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                                <strong style={{ fontSize: '13px' }}>{m.title}</strong>
                                <span style={{ fontSize: '11px', color: '#94A3B8' }}>{m.time}</span>
                              </div>
                              <div style={{ fontSize: '12px', color: '#CBD5E1', marginTop: '2px' }}>{m.detail}</div>
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                )}

                {/* CHAPTER 4: INTERACTIVE RED-PIN VET RADAR */}
                {activeChapter === 'vets' && (
                  <motion.div
                    key="vets"
                    className="plx-stage-body"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ duration: 0.24 }}
                  >
                    <div>
                      <div className="plx-vet-radar">
                        {DEMO_CLINICS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            className={`plx-red-pin-btn ${selectedPin.id === c.id ? 'active' : ''}`}
                            style={{ left: c.x, top: c.y }}
                            onMouseEnter={() => setSelectedPin(c)}
                            onClick={() => setSelectedPin(c)}
                            aria-label={c.name}
                          >
                            <MapPin size={15} />
                          </button>
                        ))}
                        <span style={{ position: 'absolute', bottom: '10px', left: '12px', fontSize: '11px', color: '#94A3B8', fontWeight: 600 }}>
                          Hover or tap any red pin to preview clinic
                        </span>
                      </div>

                      <motion.div
                        key={selectedPin.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="plx-sim-surface"
                        style={{ marginTop: '12px' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <strong style={{ fontSize: '14.5px' }}>{selectedPin.name}</strong>
                          <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#7DD3FC' }}>{selectedPin.dist}</span>
                        </div>
                        <div style={{ fontSize: '12px', color: '#CBD5E1' }}>{selectedPin.road} • {selectedPin.hours}</div>
                      </motion.div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: ASYMMETRIC EDITORIAL PHOTO MOSAIC */}
      <section id="ecosystem" className="plx-mosaic-section">
        <div className="plx-container">
          <motion.div
            className="plx-story-header"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
          >
            <span className="plx-eyebrow-num">Complete Ecosystem</span>
            <h2 className="plx-h2">Every tool built around real pet ownership.</h2>
          </motion.div>

          {/* Row 1: Large Photo + Clean Vaccine Vault */}
          <div className="plx-mosaic-row top">
            <motion.div
              className="plx-mosaic-card photo-bg"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ root: scrollRef, once: true, amount: 0.2 }}
              transition={{ duration: 0.5 }}
            >
              <img
                src="https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=900&q=80"
                alt="Pets in PetLink Marketplace"
              />
              <div className="plx-photo-scrim">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', alignSelf: 'flex-start', padding: '5px 11px', borderRadius: '999px', background: 'rgba(255,255,255,0.16)', backdropFilter: 'blur(8px)', fontSize: '11.5px', fontWeight: 700 }}>
                  <MessageSquare size={13} />
                  <span>Direct Owner Chat</span>
                </div>
                <div>
                  <h3 className="plx-mosaic-title">Verified Pet Marketplace</h3>
                  <p className="plx-mosaic-desc">
                    Filter adoption and sale companions by breed, age, city, and vaccination status—and message owners live inside PetLink.
                  </p>
                </div>
              </div>
            </motion.div>

            <motion.div
              className="plx-mosaic-card"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ root: scrollRef, once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: 0.08 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 800, color: '#0066CC' }}>
                  <Syringe size={15} />
                  HEALTH VAULT
                </span>
                <svg width="56" height="56" viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r="22" stroke="#E2E8F0" strokeWidth="5" fill="none" />
                  <motion.circle
                    cx="28"
                    cy="28"
                    r="22"
                    stroke="#16A34A"
                    strokeWidth="5"
                    strokeLinecap="round"
                    fill="none"
                    transform="rotate(-90 28 28)"
                    initial={{ pathLength: 0 }}
                    whileInView={{ pathLength: 0.92 }}
                    viewport={{ root: scrollRef, once: true, amount: 0.5 }}
                    transition={{ duration: 1.1, ease: 'easeOut' }}
                  />
                  <text x="28" y="32" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0F172A">100%</text>
                </svg>
              </div>
              <div>
                <h3 className="plx-mosaic-title">Digital Pet Records & Vaccines</h3>
                <p className="plx-mosaic-desc">
                  Store microchip IDs, clinical reports, and upcoming vaccine boosters so you never miss a due date.
                </p>
              </div>
            </motion.div>
          </div>

          {/* Row 2: Interactive Store Checkout + Dynamic Ratings */}
          <div className="plx-mosaic-row bottom">
            <motion.div
              className="plx-mosaic-card"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ root: scrollRef, once: true, amount: 0.2 }}
              transition={{ duration: 0.5 }}
            >
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setDemoPayMethod('safepay')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 12px',
                    borderRadius: '10px',
                    border: '1.5px solid',
                    borderColor: demoPayMethod === 'safepay' ? '#0066CC' : '#E2E8F0',
                    background: demoPayMethod === 'safepay' ? '#EFF6FF' : '#FFFFFF',
                    color: demoPayMethod === 'safepay' ? '#0066CC' : '#475569',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <CreditCard size={14} /> Safepay Pakistan
                </button>
                <button
                  type="button"
                  onClick={() => setDemoPayMethod('cod')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 12px',
                    borderRadius: '10px',
                    border: '1.5px solid',
                    borderColor: demoPayMethod === 'cod' ? '#16A34A' : '#E2E8F0',
                    background: demoPayMethod === 'cod' ? '#F0FDF4' : '#FFFFFF',
                    color: demoPayMethod === 'cod' ? '#15803D' : '#475569',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <Banknote size={14} /> Cash on Delivery
                </button>
              </div>

              <div>
                <h3 className="plx-mosaic-title">PetLink Store & Order Tracking</h3>
                <p className="plx-mosaic-desc">
                  {demoPayMethod === 'safepay'
                    ? 'Pay securely in PKR with Pakistani debit/credit cards, bank accounts, or mobile wallets via Safepay.'
                    : 'Prefer paying at your doorstep? Place Cash on Delivery orders and track dispatch live from your Profile.'}
                </p>
              </div>
            </motion.div>

            <motion.div
              className="plx-mosaic-card ink plx-mosaic-map-card"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ root: scrollRef, once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: 0.08 }}
            >
              <div className="plx-mosaic-map">
                {/* Stylized road network SVG */}
                <svg className="plx-mosaic-map-svg" viewBox="0 0 460 190" fill="none" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M-10 148 C 90 120, 180 140, 270 96 C 350 56, 405 64, 470 30" stroke="rgba(147, 197, 253, 0.34)" strokeWidth="2.5" />
                  <path d="M40 -10 C 90 60, 128 118, 178 200" stroke="rgba(147, 197, 253, 0.22)" strokeWidth="2" />
                  <path d="M230 -10 C 260 66, 300 122, 356 200" stroke="rgba(147, 197, 253, 0.2)" strokeWidth="2" />
                  <path d="M-10 62 C 130 58, 225 78, 470 118" stroke="rgba(255, 255, 255, 0.14)" strokeWidth="1.5" strokeDasharray="5 5" />
                  <circle cx="215" cy="94" r="56" stroke="rgba(56, 189, 248, 0.22)" strokeWidth="1.5" />
                  <circle cx="215" cy="94" r="96" stroke="rgba(56, 189, 248, 0.12)" strokeWidth="1" />
                </svg>

                <div className="plx-mosaic-map-legend">
                  <span><i className="dot-vet" /> Vet Clinics</span>
                  <span><i className="dot-shelter" /> Shelters</span>
                </div>

                {MOSAIC_MAP_SPOTS.map((spot) => {
                  const isActive = activeMapSpot.id === spot.id;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      className={`plx-mosaic-pin ${spot.kind} ${isActive ? 'active' : ''}`}
                      style={{ left: spot.x, top: spot.y }}
                      onMouseEnter={() => setActiveMapSpot(spot)}
                      onClick={() => setActiveMapSpot(spot)}
                      aria-label={spot.name}
                    >
                      <MapPin size={14} />
                    </button>
                  );
                })}

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeMapSpot.id}
                    className="plx-mosaic-map-hud"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                  >
                    <div>
                      <div className="plx-hud-title">{activeMapSpot.name}</div>
                      <div className="plx-hud-sub">{activeMapSpot.area}</div>
                    </div>
                    <span className={`plx-hud-pill ${activeMapSpot.kind}`}>{activeMapSpot.badge}</span>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div style={{ marginTop: '16px' }}>
                <h3 className="plx-mosaic-title">Live Vet & Shelter Map</h3>
                <p className="plx-mosaic-desc">
                  Hover or tap pins across Lahore, Karachi & Islamabad to inspect nearby veterinary clinics and verified boarding shelters with one-tap directions.
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 5: EXPANDING INTERACTIVE DUAL-ROLE SPLIT */}
      <section id="paths" className="plx-split-section">
        <div className="plx-container">
          <div className="plx-expand-split">
            <div
              className={`plx-expand-panel parent ${expandedSplit === 'parent' ? 'expanded' : ''}`}
              onMouseEnter={() => setExpandedSplit('parent')}
              onClick={() => setExpandedSplit('parent')}
            >
              <div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 800, color: '#0066CC' }}>
                  <PawPrint size={15} /> FOR PET PARENTS
                </span>
                <h3>Everything for your furry family.</h3>
                <p>Keep vaccines organized, board pets safely with live care updates, locate emergency vets, and shop in PKR.</p>
                <div className="plx-check-stack">
                  <div className="plx-check-row"><Check size={15} color="#16A34A" /><span>Live meal, mood & road pickup tracking</span></div>
                  <div className="plx-check-row"><Check size={15} color="#16A34A" /><span>One-click booking cancellation before check-in</span></div>
                  <div className="plx-check-row"><Check size={15} color="#16A34A" /><span>Real-time notifications & owner chat</span></div>
                </div>
              </div>
              <div>
                <button type="button" className="plx-btn-blue" onClick={() => onNavigateToSignup('user')}>
                  <span>Create Pet Parent Account</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>

            <div
              className={`plx-expand-panel provider ${expandedSplit === 'provider' ? 'expanded' : ''}`}
              onMouseEnter={() => setExpandedSplit('provider')}
              onClick={() => setExpandedSplit('provider')}
            >
              <div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 800, color: '#FCD34D' }}>
                  <Building2 size={15} /> FOR SHELTER PROVIDERS
                </span>
                <h3>Run your boarding facility like a pro.</h3>
                <p>Publish your shelter in 12 guided steps, manage spaces & services, and keep pet parents delighted with live updates.</p>
                <div className="plx-check-stack">
                  <div className="plx-check-row"><Check size={15} color="#4ADE80" /><span>Post daily meal logs, photos & road checkpoints</span></div>
                  <div className="plx-check-row"><Check size={15} color="#4ADE80" /><span>Track Safepay online & Cash-at-Shelter payments</span></div>
                  <div className="plx-check-row"><Check size={15} color="#4ADE80" /><span>Build verified ratings from completed stays</span></div>
                </div>
              </div>
              <div>
                <button type="button" className="plx-btn-light" onClick={() => onNavigateToSignup('shelter_provider')}>
                  <span>Register Your Shelter</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: CLOSING CURTAIN & FOOTER */}
      <section className="plx-closing">
        <div className="plx-container">
          <motion.div
            className="plx-closing-inner"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, once: true, amount: 0.3 }}
            transition={{ duration: 0.5 }}
          >
            <h2 className="plx-closing-h2">Ready when your pet is.</h2>
            <p className="plx-closing-sub">
              Join pet parents and verified boarding shelters across Pakistan on PetLink.
            </p>
            <div className="plx-closing-btns">
              <button type="button" className="plx-btn-light" onClick={() => onNavigateToSignup('user')}>
                <span>Create Free Account</span>
                <ArrowRight size={16} />
              </button>
              <button type="button" className="plx-btn-dark-outline" onClick={onNavigateToLogin}>
                <span>Sign In</span>
              </button>
            </div>
          </motion.div>

          <footer className="plx-footer-bar">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', color: '#FFFFFF', fontWeight: 800 }}>
              <ShieldCheck size={16} color="#38BDF8" />
              <span>PetLink</span>
              <span style={{ color: '#94A3B8', fontWeight: 500 }}>— Bringing paws and people together.</span>
            </div>
            <div>Group ID: S26SE025 | UCP</div>
          </footer>
        </div>
      </section>
    </div>
  );
}
