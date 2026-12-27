import React, { useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  PawPrint,
  Building2,
  Stethoscope,
  HeartHandshake,
  Store,
  ShieldCheck,
  Truck,
  Utensils,
  Star,
  MapPin,
  Check,
  CheckCircle2,
  CreditCard,
  Clock,
  Navigation,
  MessageSquare,
  Syringe
} from 'lucide-react';
import './LandingPage.css';

const FEATURES = [
  {
    icon: Building2,
    tone: 'amber',
    title: 'Verified Shelter Boarding',
    desc: 'Book trusted boarding shelters across Pakistan with transparent daily rates, live capacity, and one-shelter-per-pet protection.',
    bullets: ['Automatic In Shelter pet status', 'Cash at Shelter or Safepay Pakistan', 'Instant booking cancellation before check-in']
  },
  {
    icon: Truck,
    tone: 'blue',
    title: 'Live Care & Road Pickup Tracker',
    desc: 'Never wonder how your pet is doing. Track every meal, shelter area, driver checkpoint, and ETA in real time.',
    bullets: ['Daily meal, walk & mood logs', '5-stage home pickup road tracker', 'Direct chat with your shelter provider']
  },
  {
    icon: Stethoscope,
    tone: 'red',
    title: 'Find Nearby Veterinary Clinics',
    desc: 'Discover real veterinary hospitals near your live GPS location using clean cards or an interactive red-pin map.',
    bullets: ['Hover pins for instant clinic details', 'One-click Google Maps directions', 'Direct access to Google Reviews']
  },
  {
    icon: HeartHandshake,
    tone: 'green',
    title: 'Pet Marketplace & Live Chat',
    desc: 'Browse verified pets for adoption or sale with rich filters, saved favorites, and instant owner-to-owner messaging.',
    bullets: ['Filter by city, breed, age & vaccine', 'Real-time Pet Messages inbox', 'Clean verified pet listings']
  },
  {
    icon: Store,
    tone: 'teal',
    title: 'PetLink E-Commerce Store',
    desc: 'Shop curated pet food, grooming essentials, and toys with Safepay Pakistan checkout or Cash on Delivery.',
    bullets: ['Safepay Card, Bank & Wallet support', 'Cash on Delivery across Pakistan', 'Dynamic order tracking in your profile']
  },
  {
    icon: Syringe,
    tone: 'slate',
    title: 'Pet Profiles & Vaccine Vault',
    desc: 'Keep every companion’s microchip ID, vaccination timeline, clinic records, and documents organized in one dashboard.',
    bullets: ['Upcoming vaccination alerts', 'Medical history & document uploads', 'Multi-pet family management']
  }
];

const SPOTLIGHT_TABS = [
  {
    id: 'meals',
    title: 'Live Meal & Care Updates',
    sub: 'See what your pet ate, their current kennel/play area, mood, and shelter photos.',
    Icon: Utensils,
    badge: 'Care Log • Live Feed',
    heading: 'Morning Meal Served — Snowy (Persian Cat)',
    body: 'Fed boiled chicken with Royal Canin dry kibble and fresh water. Resting calmly in Indoor Suite #3 after 20 minutes of supervised playtime.',
    meta: ['Location: Indoor Suite #3', 'Mood: Eating Well', 'Updated: 12 mins ago']
  },
  {
    id: 'pickup',
    title: 'On-the-Road Pickup Tracking',
    sub: 'Follow every transport milestone from dispatch to safe arrival at the shelter.',
    Icon: Truck,
    badge: 'Home Pickup • En Route',
    heading: 'Driver Ali Raza is On the Road (ETA: 10 mins)',
    body: 'Vehicle: White Suzuki Van (LEA-4521) • Current Checkpoint: Crossing Liberty Chowk, heading toward DHA Phase 5.',
    meta: ['Stage: On the Road', 'Driver: 0300-1234567', 'Safe Pet Carrier Verified'],
    showStages: true
  },
  {
    id: 'reviews',
    title: 'Post-Stay Verified Reviews',
    sub: 'Every shelter score is calculated dynamically from real completed pet stays.',
    Icon: Star,
    badge: 'Dynamic Rating • 100% Real',
    heading: 'Stay Completed — Rate Your Shelter Experience',
    body: 'Once a shelter marks a stay Completed, the pet automatically returns to Active status and the owner submits a verified 1–5 star rating.',
    meta: ['Verified Stay Only', 'Live Rating Aggregation', 'Shelter Provider Replies']
  }
];

const STEPS = [
  {
    num: '01',
    title: 'Create Your PetLink Account',
    desc: 'Register as a Pet Parent or Shelter Provider in seconds and add your companions’ profiles, vaccines, and preferences.'
  },
  {
    num: '02',
    title: 'Book Shelters, Find Vets & Shop',
    desc: 'Explore verified boarding shelters, locate nearby vets on the live map, browse the pet marketplace, or order supplies.'
  },
  {
    num: '03',
    title: 'Track Everything in Real Time',
    desc: 'Follow live shelter meal updates, pickup road checkpoints, chat messages, notifications, and store orders from one workspace.'
  }
];

export default function LandingPage({ onNavigateToLogin, onNavigateToSignup }) {
  const scrollRef = useRef(null);
  const [activeSpotlight, setActiveSpotlight] = useState('meals');

  const { scrollYProgress } = useScroll({ container: scrollRef });
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 24,
    restDelta: 0.001
  });

  // Subtle hero parallax while scrolling down
  const heroVisualY = useTransform(scrollYProgress, [0, 0.25], [0, -28]);

  const scrollToSection = (sectionId) => {
    const root = scrollRef.current;
    const target = document.getElementById(sectionId);
    if (root && target) {
      const top = target.offsetTop - 72;
      root.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  };

  const currentTab = SPOTLIGHT_TABS.find(t => t.id === activeSpotlight) || SPOTLIGHT_TABS[0];

  return (
    <div className="lp-scroll-root" ref={scrollRef}>
      {/* Animated Scroll Progress Indicator */}
      <motion.div className="lp-progress-bar" style={{ scaleX }} />

      {/* Sticky Glass Navbar */}
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <button
            type="button"
            className="lp-brand"
            onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <img
              src="/logo/logo.jpeg"
              alt="PetLink Logo"
              className="lp-brand-logo"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/logo/logo.png';
              }}
            />
            <span className="lp-brand-name">PetLink</span>
          </button>

          <nav className="lp-nav-links" aria-label="Landing page sections">
            <button type="button" className="lp-nav-link" onClick={() => scrollToSection('features')}>Features</button>
            <button type="button" className="lp-nav-link" onClick={() => scrollToSection('tracker')}>Live Tracker</button>
            <button type="button" className="lp-nav-link" onClick={() => scrollToSection('how-it-works')}>How It Works</button>
            <button type="button" className="lp-nav-link" onClick={() => scrollToSection('roles')}>For Shelters</button>
          </nav>

          <div className="lp-nav-actions">
            <button type="button" className="lp-btn-ghost" onClick={onNavigateToLogin}>
              Sign In
            </button>
            <button type="button" className="lp-btn-primary" onClick={() => onNavigateToSignup('user')}>
              <span>Get Started</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </header>

      {/* SECTION 1: ANIMATED HERO */}
      <section className="lp-hero">
        <div className="lp-container">
          <div className="lp-hero-grid">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
            >
              <div className="lp-eyebrow-pill">
                <span className="lp-eyebrow-dot" />
                <span>Pakistan's Connected Pet Care Ecosystem</span>
              </div>

              <h1 className="lp-hero-title">
                Everything Your Pet Needs,{' '}
                <span className="lp-hero-highlight">Connected in One Place.</span>
              </h1>

              <p className="lp-hero-desc">
                PetLink brings verified shelter boarding with live meal and road pickup tracking,
                GPS veterinary clinic discovery, a trusted pet marketplace, and an e-commerce store
                together in one seamless platform.
              </p>

              <div className="lp-hero-cta-row">
                <button
                  type="button"
                  className="lp-btn-primary lp-btn-lg"
                  onClick={() => onNavigateToSignup('user')}
                >
                  <span>Get Started Free</span>
                  <ArrowRight size={17} />
                </button>
                <button
                  type="button"
                  className="lp-btn-ghost lp-btn-lg"
                  onClick={() => scrollToSection('features')}
                >
                  Explore Platform
                </button>
              </div>

              <div className="lp-hero-trust-row">
                <span className="lp-trust-item">
                  <ShieldCheck size={15} color="#16A34A" />
                  <span>Verified Shelters</span>
                </span>
                <span className="lp-trust-item">
                  <MapPin size={15} color="#DC2626" />
                  <span>Live GPS Vet Map</span>
                </span>
                <span className="lp-trust-item">
                  <CreditCard size={15} color="#0066CC" />
                  <span>Safepay Pakistan & COD</span>
                </span>
              </div>
            </motion.div>

            {/* Right Animated Live Preview Stage */}
            <motion.div
              className="lp-hero-visual"
              style={{ y: heroVisualY }}
              initial={{ opacity: 0, scale: 0.96, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.12, ease: 'easeOut' }}
            >
              <motion.div
                className="lp-float-badge top-right"
                animate={{ y: [0, -7, 0] }}
                transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
              >
                <Star size={15} fill="#F59E0B" color="#F59E0B" />
                <span>Real Verified Shelter Ratings</span>
              </motion.div>

              <div className="lp-mockup-card">
                <div className="lp-mockup-top">
                  <div className="lp-mockup-pet">
                    <div className="lp-mockup-avatar">
                      <PawPrint size={22} />
                    </div>
                    <div>
                      <div className="lp-mockup-pet-name">Snowy • Persian Cat</div>
                      <div className="lp-mockup-pet-sub">Paw Pet Shelter, DHA Lahore</div>
                    </div>
                  </div>
                  <span className="lp-amber-pill">In Shelter</span>
                </div>

                <div className="lp-mockup-feed">
                  <div className="lp-feed-row">
                    <div className="lp-feed-icon meal">
                      <Utensils size={16} />
                    </div>
                    <div>
                      <div className="lp-feed-title">Meal Logged • 15m ago</div>
                      <div className="lp-feed-sub">Boiled chicken, kibble & fresh water • Eating Well</div>
                    </div>
                  </div>

                  <div className="lp-feed-row">
                    <div className="lp-feed-icon road">
                      <Navigation size={16} />
                    </div>
                    <div>
                      <div className="lp-feed-title">Pickup Status: Arrived at Shelter</div>
                      <div className="lp-feed-sub">Currently relaxing in Indoor Suite #3</div>
                    </div>
                  </div>

                  <div className="lp-feed-row">
                    <div className="lp-feed-icon vet">
                      <Stethoscope size={16} />
                    </div>
                    <div>
                      <div className="lp-feed-title">Nearest Emergency Vet • 2.0 km</div>
                      <div className="lp-feed-sub">Live GPS directions & Google Reviews ready</div>
                    </div>
                  </div>
                </div>

                <div className="lp-mockup-bottom-bar">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={14} />
                    <span>Live Updates Synced</span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#16A34A' }}>
                    <CheckCircle2 size={14} />
                    <span>Paid via Safepay</span>
                  </span>
                </div>
              </div>

              <motion.div
                className="lp-float-badge bottom-left"
                animate={{ y: [0, 7, 0] }}
                transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
              >
                <MessageSquare size={15} color="#0066CC" />
                <span>Direct Owner & Shelter Chat</span>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 2: ECOSYSTEM STRIP */}
      <section className="lp-strip">
        <div className="lp-container">
          <div className="lp-strip-grid">
            {[
              { icon: PawPrint, val: '6 Core Modules', label: 'All-in-One Pet Workspace' },
              { icon: Building2, val: 'Live Shelter Care', label: 'Meals, Mood & Road Tracking' },
              { icon: MapPin, val: 'GPS Vet Discovery', label: 'Cards + Interactive Red-Pin Map' },
              { icon: CreditCard, val: 'Safepay + COD', label: 'Built for Pet Owners in Pakistan' }
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.val}
                  className="lp-stat-box"
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ root: scrollRef, once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: idx * 0.07 }}
                >
                  <div className="lp-stat-icon">
                    <Icon size={20} />
                  </div>
                  <div>
                    <div className="lp-stat-val">{item.val}</div>
                    <div className="lp-stat-label">{item.label}</div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 3: SCROLL-REVEAL BENTO FEATURES */}
      <section id="features" className="lp-section">
        <div className="lp-container">
          <motion.div
            className="lp-section-head"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, once: true, amount: 0.25 }}
            transition={{ duration: 0.45 }}
          >
            <span className="lp-section-tag">Platform Capabilities</span>
            <h2 className="lp-section-title">Designed for Every Moment of Pet Parenthood</h2>
            <p className="lp-section-desc">
              From finding an emergency clinic nearby to monitoring what your pet ate at a boarding shelter, every tool works seamlessly together.
            </p>
          </motion.div>

          <div className="lp-bento-grid">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.article
                  key={feat.title}
                  className="lp-feature-card"
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ root: scrollRef, once: true, amount: 0.15 }}
                  transition={{ duration: 0.45, delay: (idx % 3) * 0.08 }}
                >
                  <div className={`lp-feature-icon ${feat.tone}`}>
                    <Icon size={22} />
                  </div>
                  <h3>{feat.title}</h3>
                  <p>{feat.desc}</p>
                  <div className="lp-feature-bullets">
                    {feat.bullets.map((b) => (
                      <div key={b} className="lp-feature-bullet">
                        <Check size={14} color="#16A34A" style={{ flexShrink: 0 }} />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 4: INTERACTIVE LIVE SHELTER TRACKER SPOTLIGHT */}
      <section id="tracker" className="lp-section tinted">
        <div className="lp-container">
          <motion.div
            className="lp-section-head"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, once: true, amount: 0.25 }}
            transition={{ duration: 0.45 }}
          >
            <span className="lp-section-tag">Live Shelter Transparency</span>
            <h2 className="lp-section-title">Peace of Mind While Your Pet Is Away</h2>
            <p className="lp-section-desc">
              Click through each stage below to see how PetLink keeps pet owners and shelter providers synced from pickup to checkout.
            </p>
          </motion.div>

          <div className="lp-spotlight-wrap">
            <div className="lp-spotlight-tabs" role="tablist" aria-label="Shelter tracker features">
              {SPOTLIGHT_TABS.map((tab) => {
                const TabIcon = tab.Icon;
                const isActive = tab.id === activeSpotlight;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`lp-spotlight-tab ${isActive ? 'active' : ''}`}
                    onClick={() => setActiveSpotlight(tab.id)}
                  >
                    <div className="lp-stat-icon" style={{ width: '36px', height: '36px' }}>
                      <TabIcon size={17} />
                    </div>
                    <div>
                      <h4>{tab.title}</h4>
                      <p>{tab.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lp-spotlight-stage">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentTab.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.24 }}
                >
                  <div className="lp-stage-header">
                    <span className="lp-stage-badge">{currentTab.badge}</span>
                    <span style={{ fontSize: '12px', color: '#94A3B8', fontWeight: 600 }}>PetLink Live Tracker</span>
                  </div>

                  <div className="lp-stage-panel">
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 800, color: '#FFFFFF' }}>
                      {currentTab.heading}
                    </h3>
                    <p style={{ margin: '0 0 14px 0', fontSize: '13.5px', color: '#CBD5E1', lineHeight: 1.6 }}>
                      {currentTab.body}
                    </p>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {currentTab.meta.map((m) => (
                        <span
                          key={m}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            background: 'rgba(255,255,255,0.09)',
                            border: '1px solid rgba(255,255,255,0.14)',
                            fontSize: '12px',
                            fontWeight: 600,
                            color: '#E2E8F0'
                          }}
                        >
                          {m}
                        </span>
                      ))}
                    </div>

                    {currentTab.showStages && (
                      <div className="lp-stage-steps">
                        {['Scheduled', 'Dispatched', 'On the Road', 'Picked Up', 'Arrived'].map((st, idx) => (
                          <div
                            key={st}
                            className={`lp-stage-step ${idx < 2 ? 'done' : idx === 2 ? 'current' : ''}`}
                          >
                            {idx + 1}. {st}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: HOW IT WORKS */}
      <section id="how-it-works" className="lp-section">
        <div className="lp-container">
          <motion.div
            className="lp-section-head"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, once: true, amount: 0.25 }}
            transition={{ duration: 0.45 }}
          >
            <span className="lp-section-tag">How It Works</span>
            <h2 className="lp-section-title">Up and Running in Three Simple Steps</h2>
          </motion.div>

          <div className="lp-steps-grid">
            {STEPS.map((st, idx) => (
              <motion.div
                key={st.num}
                className="lp-step-card"
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ root: scrollRef, once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.1 }}
              >
                <div className="lp-step-num">{st.num}</div>
                <h3>{st.title}</h3>
                <p>{st.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: DUAL ROLES (PET PARENTS & SHELTER PROVIDERS) */}
      <section id="roles" className="lp-section tinted">
        <div className="lp-container">
          <motion.div
            className="lp-section-head"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, once: true, amount: 0.25 }}
            transition={{ duration: 0.45 }}
          >
            <span className="lp-section-tag">Built for Everyone</span>
            <h2 className="lp-section-title">Two Dedicated Dashboards, One Ecosystem</h2>
          </motion.div>

          <div className="lp-roles-grid">
            <motion.div
              className="lp-role-card"
              initial={{ opacity: 0, x: -18 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ root: scrollRef, once: true, amount: 0.2 }}
              transition={{ duration: 0.45 }}
            >
              <div className="lp-feature-icon blue">
                <PawPrint size={22} />
              </div>
              <h3>For Pet Parents</h3>
              <p>Manage all your pets, book safe shelters, track meals & road pickups, find nearby vets, and shop pet essentials effortlessly.</p>
              <div className="lp-role-list">
                <div className="lp-role-item"><Check size={15} color="#16A34A" /><span>Digital pet health & vaccination vault</span></div>
                <div className="lp-role-item"><Check size={15} color="#16A34A" /><span>Live sheltered pet meal & pickup tracker</span></div>
                <div className="lp-role-item"><Check size={15} color="#16A34A" /><span>GPS vet map, marketplace chat & store orders</span></div>
              </div>
              <div style={{ marginTop: 'auto' }}>
                <button type="button" className="lp-btn-primary" onClick={() => onNavigateToSignup('user')}>
                  <span>Join as Pet Parent</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </motion.div>

            <motion.div
              className="lp-role-card dark"
              initial={{ opacity: 0, x: 18 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ root: scrollRef, once: true, amount: 0.2 }}
              transition={{ duration: 0.45 }}
            >
              <div className="lp-feature-icon amber">
                <Building2 size={22} />
              </div>
              <h3>For Shelter Providers</h3>
              <p>List your boarding facility, manage live capacity & services, post daily care logs, update road pickups, and build verified ratings.</p>
              <div className="lp-role-list">
                <div className="lp-role-item"><Check size={15} color="#4ADE80" /><span>12-step guided shelter profile & service manager</span></div>
                <div className="lp-role-item"><Check size={15} color="#4ADE80" /><span>One-click care/meal logs & pickup tracking updates</span></div>
                <div className="lp-role-item"><Check size={15} color="#4ADE80" /><span>Direct owner chat, payment status & verified reviews</span></div>
              </div>
              <div style={{ marginTop: 'auto' }}>
                <button type="button" className="lp-btn-white" style={{ padding: '10px 18px', fontSize: '13.5px' }} onClick={() => onNavigateToSignup('shelter_provider')}>
                  <span>Register Your Shelter</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 7: FINAL CTA BANNER */}
      <section className="lp-cta-section">
        <div className="lp-container">
          <motion.div
            className="lp-cta-box"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ root: scrollRef, once: true, amount: 0.25 }}
            transition={{ duration: 0.5 }}
          >
            <h2>Ready to Experience Smarter Pet Care?</h2>
            <p>
              Join PetLink today to protect your pets with verified shelters, live care updates,
              nearby veterinary discovery, and effortless pet shopping.
            </p>
            <div className="lp-cta-actions">
              <button type="button" className="lp-btn-white" onClick={() => onNavigateToSignup('user')}>
                <span>Create Free Account</span>
                <ArrowRight size={16} />
              </button>
              <button type="button" className="lp-btn-outline-white" onClick={onNavigateToLogin}>
                <span>Sign In to Dashboard</span>
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-inner">
            <div className="lp-footer-brand">
              <img
                src="/logo/logo.jpeg"
                alt="PetLink"
                style={{ width: '28px', height: '28px', borderRadius: '7px', objectFit: 'cover' }}
              />
              <span>PetLink</span>
              <span style={{ fontWeight: 500, color: '#64748B' }}>— Bringing paws and people together, one click at a time.</span>
            </div>
            <div>Group ID: S26SE025 | UCP</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
