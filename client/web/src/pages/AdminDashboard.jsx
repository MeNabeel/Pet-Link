import API_URL from '@/config';
import React, { useState, useEffect, useRef } from 'react';
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import {
  Users, PawPrint, HeartHandshake, FileText, ShoppingBag, FolderOpen,
  CreditCard, Bell, BellOff, LogOut, Search, Calendar,
  Sliders, PackageOpen, LayoutDashboard,
  ShieldCheck, Menu, X, ChevronDown, ChevronRight, RefreshCw
} from 'lucide-react';
import AdminUsersManager from './AdminUsersManager';
import AdminCategoryManager from './AdminCategoryManager';
import AdminProductManager from './AdminProductManager';
import AdminMarketplaceManager from './AdminMarketplaceManager';
import {
  AdminPetsManager,
  AdminSheltersManager,
  AdminOrdersManager,
  AdminPaymentsManager,
  AdminNotificationsManager,
  AdminReportsManager,
  AdminSettingsManager
} from './AdminModules';
import { getAuthHeaders } from '../utils/authHeaders';
import { toast } from '../utils/toast';
import UserAvatar from '../components/UserAvatar';
import './Dashboard.css';
import './AdminConsole.css';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogCancel, AlertDialogAction
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/Skeleton';

const ADMIN_NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'pets', label: 'Pet Profiles', icon: PawPrint },
  { id: 'marketplace', label: 'Marketplace', icon: HeartHandshake },
  { id: 'shelter', label: 'Shelter Requests', icon: Calendar },
  { id: 'products', label: 'Products', icon: ShoppingBag },
  { id: 'categories', label: 'Categories', icon: FolderOpen },
  { id: 'orders', label: 'Orders', icon: PackageOpen },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Sliders }
];

export default function AdminDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSignoutOpen, setIsSignoutOpen] = useState(false);

  // Header Interactive States
  const [headerSearch, setHeaderSearch] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isNotifDropdownOpen, setIsNotifDropdownOpen] = useState(false);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [adminNotifications, setAdminNotifications] = useState([]);

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const searchRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    users: 0,
    pets: 0,
    inShelterPets: 0,
    listings: 0,
    products: 0,
    shelters: 0,
    orders: 0,
    revenue: '0 PKR',
    totalRevenueNum: 0,
    storeRevenue: 0,
    shelterRevenue: 0,
    bookings: 0,
    pendingOrders: 0,
    completedOrders: 0,
    notifications: 0,
    growthSeries: [],
    revenueSeries: [],
    logs: []
  });

  const userId = user?._id || user?.id;

  const fetchAnalytics = async () => {
    if (!userId) return;
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/auth/analytics`, {
        headers: getAuthHeaders(user)
      });
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Error fetching analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchNotifications = async () => {
    if (!userId) return;
    try {
      const res = await fetch(`${API_URL}/api/notifications`, {
        headers: getAuthHeaders(user)
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.notifications)) {
          setAdminNotifications(data.notifications);
        }
      }
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    if (userId) {
      fetchAnalytics();
      fetchNotifications();
    }
  }, [userId]);

  // Close header dropdowns on outside click or Escape
  useEffect(() => {
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setIsNotifDropdownOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setIsProfileDropdownOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target)) setIsSearchFocused(false);
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setIsNotifDropdownOpen(false);
        setIsProfileDropdownOpen(false);
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const unreadCount = adminNotifications.filter(n => !n.isRead).length;

  const handleMarkAllRead = async () => {
    setAdminNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    try {
      await fetch(`${API_URL}/api/notifications/read-all`, {
        method: 'PUT',
        headers: getAuthHeaders(user)
      });
      toast.success('All admin notifications marked as read.');
    } catch {
      // Ignored
    }
  };

  const currentNavMeta = ADMIN_NAV_ITEMS.find(i => i.id === activeTab) || ADMIN_NAV_ITEMS[0];

  const matchingNavItems = headerSearch.trim()
    ? ADMIN_NAV_ITEMS.filter(item => item.label.toLowerCase().includes(headerSearch.trim().toLowerCase()))
    : ADMIN_NAV_ITEMS;

  return (
    <div className="dash-container admin-shell">
      {/* FULLY FUNCTIONAL ADMIN HEADER */}
      <header className="dash-header">
        <div className="dash-header-left">
          <button
            type="button"
            className="dash-sidebar-toggle-btn"
            onClick={() => {
              if (window.innerWidth <= 991) {
                setIsMobileSidebarOpen(prev => !prev);
              } else {
                setIsSidebarOpen(prev => !prev);
              }
            }}
            aria-label="Toggle admin navigation"
          >
            {(window.innerWidth <= 991 ? isMobileSidebarOpen : !isSidebarOpen) ? <Menu size={18} /> : <X size={18} />}
          </button>

          <div className="dash-brand" onClick={() => setActiveTab('dashboard')} style={{ cursor: 'pointer' }}>
            <img src="/logo/logo.jpeg" alt="PetLink Logo" className="dash-logo" />
            <h1 className="dash-brand-name">
              <span className="dash-brand-title-full">
                <span style={{ color: '#EAB308' }}>PetLink Admin</span>
                <span style={{ color: '#94A3B8', fontWeight: 500, margin: '0 6px' }}>/</span>
                <span>{currentNavMeta.label}</span>
              </span>
              <span className="dash-brand-title-short">{currentNavMeta.label}</span>
            </h1>
          </div>
        </div>

        {/* Working Quick-Jump Header Search */}
        <div className="admin-header-search" ref={searchRef}>
          <Search size={14} className="admin-header-search-icon" />
          <input
            type="text"
            className="admin-header-search-input"
            placeholder="Jump to Users, Orders, Shelters, Reports..."
            value={headerSearch}
            onFocus={() => setIsSearchFocused(true)}
            onChange={(e) => {
              setHeaderSearch(e.target.value);
              setIsSearchFocused(true);
            }}
          />
          {isSearchFocused && (
            <div className="admin-search-dropdown">
              {matchingNavItems.length === 0 ? (
                <div style={{ padding: '8px 10px', fontSize: '12px', color: '#64748B' }}>No matching admin module</div>
              ) : (
                matchingNavItems.slice(0, 6).map(item => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="admin-search-result-btn"
                      onClick={() => {
                        setActiveTab(item.id);
                        setHeaderSearch('');
                        setIsSearchFocused(false);
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <Icon size={14} color="#0066CC" />
                        <span>{item.label}</span>
                      </span>
                      <ChevronRight size={13} color="#94A3B8" />
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right Interactive Controls: Refresh, Notifications Popover, Admin Profile Dropdown */}
        <div className="dash-header-right">
          <button
            type="button"
            className="dash-notif-btn"
            title="Refresh live telemetry"
            aria-label="Refresh live telemetry"
            onClick={() => {
              fetchAnalytics();
              fetchNotifications();
              toast.info('Admin telemetry refreshed.');
            }}
          >
            <RefreshCw size={16} />
          </button>

          {/* Working Notifications Popover */}
          <div className="dash-notif-wrapper" ref={notifRef}>
            <button
              type="button"
              className={`dash-notif-btn ${isNotifDropdownOpen ? 'active' : ''}`}
              onClick={() => {
                setIsNotifDropdownOpen(prev => !prev);
                setIsProfileDropdownOpen(false);
              }}
              aria-label="Admin notifications"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="dash-notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </button>

            {isNotifDropdownOpen && (
              <div className="dash-notif-panel">
                <div className="dash-notif-panel-header">
                  <span className="dash-notif-panel-title">
                    <span>Admin Alerts</span>
                    {unreadCount > 0 && (
                      <span style={{ fontSize: '11px', backgroundColor: 'rgba(0, 102, 204, 0.1)', color: 'var(--color-primary)', padding: '2px 6px', borderRadius: '10px' }}>
                        {unreadCount} new
                      </span>
                    )}
                  </span>
                  {unreadCount > 0 && (
                    <button type="button" className="dash-notif-mark-all" onClick={handleMarkAllRead}>
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="dash-notif-list">
                  {adminNotifications.length === 0 ? (
                    <div className="dash-notif-empty">
                      <BellOff size={24} color="var(--color-muted)" />
                      <p className="dash-notif-empty-title">No new alerts</p>
                      <p className="dash-notif-empty-sub">All platform notifications are up to date.</p>
                    </div>
                  ) : (
                    adminNotifications.slice(0, 8).map(n => (
                      <div
                        key={n.id}
                        className={`dash-notif-item ${!n.isRead ? 'unread' : ''}`}
                        onClick={async () => {
                          setAdminNotifications(prev => prev.map(item => item.id === n.id ? { ...item, isRead: true } : item));
                          try {
                            await fetch(`${API_URL}/api/notifications/${n.id}/read`, {
                              method: 'PUT',
                              headers: getAuthHeaders(user)
                            });
                          } catch { /* ignore */ }
                        }}
                      >
                        <div className="dash-notif-content">
                          <h5 className="dash-notif-item-title">{n.title}</h5>
                          <p className="dash-notif-item-msg">{n.message}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="dash-notif-panel-footer">
                  <span
                    className="dash-notif-footer-link"
                    onClick={() => {
                      setActiveTab('notifications');
                      setIsNotifDropdownOpen(false);
                    }}
                  >
                    Open Notifications & Broadcast
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Working Admin Profile Popover */}
          <div className="dash-user-profile-wrapper" ref={profileRef}>
            <div
              className={`dash-user-profile-badge ${isProfileDropdownOpen ? 'active' : ''}`}
              onClick={() => {
                setIsProfileDropdownOpen(prev => !prev);
                setIsNotifDropdownOpen(false);
              }}
              aria-label="Administrator profile menu"
            >
              <UserAvatar src={user?.profilePic} name={user?.name || 'Admin'} alt="Admin" className="dash-user-avatar" fontSize="12px" />
              <div className="dash-user-meta">
                <span className="dash-user-name">{user?.name || 'Admin'}</span>
                <span className="dash-user-role" style={{ color: '#B45309' }}>ADMIN</span>
              </div>
              <ChevronDown size={14} className={`dash-profile-chevron ${isProfileDropdownOpen ? 'open' : ''}`} />
            </div>

            {isProfileDropdownOpen && (
              <div className="dash-profile-dropdown-menu">
                <div
                  className="dash-dropdown-item"
                  onClick={() => {
                    setActiveTab('dashboard');
                    setIsProfileDropdownOpen(false);
                  }}
                >
                  <LayoutDashboard size={15} />
                  <span>Overview Panel</span>
                </div>
                <div
                  className="dash-dropdown-item"
                  onClick={() => {
                    setActiveTab('settings');
                    setIsProfileDropdownOpen(false);
                  }}
                >
                  <Sliders size={15} />
                  <span>Platform Settings</span>
                </div>
                <div className="dash-dropdown-divider" />
                <div
                  className="dash-dropdown-item danger"
                  onClick={() => {
                    setIsSignoutOpen(true);
                    setIsProfileDropdownOpen(false);
                  }}
                >
                  <LogOut size={15} />
                  <span>Sign Out</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="dash-body">
        {isMobileSidebarOpen && (
          <div className="dash-sidebar-overlay" onClick={() => setIsMobileSidebarOpen(false)} />
        )}

        {/* Collapsible Admin Sidebar */}
        <aside className={`dash-sidebar ${!isSidebarOpen ? 'collapsed' : ''} ${isMobileSidebarOpen ? 'mobile-open' : ''}`}>
          <div className="dash-side-section-header">Administration</div>
          {ADMIN_NAV_ITEMS.map(item => {
            const Icon = item.icon;
            return (
              <span
                key={item.id}
                className={`dash-side-link ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsMobileSidebarOpen(false);
                }}
                title={item.label}
              >
                <Icon size={18} />
                <span className="dash-side-link-text">{item.label}</span>
                {item.id === 'orders' && stats.pendingOrders > 0 && (
                  <span style={{ marginLeft: 'auto', backgroundColor: '#EF4444', color: '#FFFFFF', fontSize: '10px', fontWeight: 800, padding: '1px 6px', borderRadius: '999px' }}>
                    {stats.pendingOrders}
                  </span>
                )}
                <span className="dash-side-tooltip" role="tooltip">{item.label}</span>
              </span>
            );
          })}
        </aside>

        {/* Main Admin Content Area */}
        <main className="dash-content">
          {activeTab === 'dashboard' && (
            <div className="admin-overview-pane fade-in">
              {/* Sleek Unified Executive Metrics Ribbon (replaces 8 clunky cards & Quick Launchers) */}
              {loading ? (
                <div className="admin-metrics-ribbon" style={{ padding: '16px', gap: '14px' }}>
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <div key={idx}>
                      <Skeleton width="75px" height="11px" style={{ marginBottom: '8px' }} />
                      <Skeleton width="90px" height="22px" style={{ marginBottom: '6px' }} />
                      <Skeleton width="105px" height="11px" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="admin-metrics-ribbon">
                  <button type="button" className="admin-ribbon-cell" onClick={() => setActiveTab('payments')}>
                    <div className="admin-ribbon-top">
                      <span className="admin-ribbon-label">Total Revenue</span>
                      <span className="admin-ribbon-dot" style={{ backgroundColor: '#16A34A' }} />
                    </div>
                    <div className="admin-ribbon-value" style={{ color: '#0066CC' }}>{stats.revenue}</div>
                    <div className="admin-ribbon-sub">
                      Store {Number(stats.storeRevenue || 0).toLocaleString()} • Shelter {Number(stats.shelterRevenue || 0).toLocaleString()}
                    </div>
                  </button>

                  <button type="button" className="admin-ribbon-cell" onClick={() => setActiveTab('users')}>
                    <div className="admin-ribbon-top">
                      <span className="admin-ribbon-label">Total Users</span>
                      <span className="admin-ribbon-dot" style={{ backgroundColor: '#0066CC' }} />
                    </div>
                    <div className="admin-ribbon-value">{stats.users}</div>
                    <div className="admin-ribbon-sub">Verified PetLink accounts</div>
                  </button>

                  <button type="button" className="admin-ribbon-cell" onClick={() => setActiveTab('pets')}>
                    <div className="admin-ribbon-top">
                      <span className="admin-ribbon-label">Pets & Listings</span>
                      <span className="admin-ribbon-dot" style={{ backgroundColor: '#EAB308' }} />
                    </div>
                    <div className="admin-ribbon-value">{stats.pets}</div>
                    <div className="admin-ribbon-sub">
                      {stats.listings} Marketplace • {stats.inShelterPets || 0} In Shelter
                    </div>
                  </button>

                  <button type="button" className="admin-ribbon-cell" onClick={() => setActiveTab('shelter')}>
                    <div className="admin-ribbon-top">
                      <span className="admin-ribbon-label">Shelter Stays</span>
                      <span className="admin-ribbon-dot" style={{ backgroundColor: '#D97706' }} />
                    </div>
                    <div className="admin-ribbon-value">{stats.bookings}</div>
                    <div className="admin-ribbon-sub">{stats.shelters || 0} registered shelters</div>
                  </button>

                  <button type="button" className="admin-ribbon-cell" onClick={() => setActiveTab('orders')}>
                    <div className="admin-ribbon-top">
                      <span className="admin-ribbon-label">Store Orders</span>
                      <span className="admin-ribbon-dot" style={{ backgroundColor: stats.pendingOrders > 0 ? '#EF4444' : '#16A34A' }} />
                    </div>
                    <div className="admin-ribbon-value">{stats.orders}</div>
                    <div className="admin-ribbon-sub">
                      {stats.pendingOrders} pending • {stats.completedOrders} completed • {stats.products} products
                    </div>
                  </button>
                </div>
              )}

              {/* Real Dynamic 6-Month Analytics Charts */}
              <div className="admin-charts-grid">
                <div className="admin-panel-card">
                  <h4 className="admin-panel-title">
                    <span>Platform Growth (Last 6 Months)</span>
                    <span className="admin-role-chip" style={{ background: '#EFF6FF', color: '#0066CC' }}>Live DB</span>
                  </h4>
                  <div style={{ height: '215px', width: '100%' }}>
                    {loading ? (
                      <Skeleton width="100%" height="205px" style={{ borderRadius: '10px' }} />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={stats.growthSeries || []} margin={{ top: 8, right: 14, left: -16, bottom: 0 }}>
                          <defs>
                            <linearGradient id="adminUsersGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#0066CC" stopOpacity={0.25} />
                              <stop offset="95%" stopColor="#0066CC" stopOpacity={0.02} />
                            </linearGradient>
                            <linearGradient id="adminPetsGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#16A34A" stopOpacity={0.22} />
                              <stop offset="95%" stopColor="#16A34A" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                          <XAxis dataKey="month" tickLine={false} axisLine={false} style={{ fontSize: '11px', fill: '#64748B', fontWeight: '600' }} />
                          <YAxis allowDecimals={false} tickLine={false} axisLine={false} style={{ fontSize: '11px', fill: '#64748B', fontWeight: '600' }} />
                          <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '12px', fontWeight: '700' }} />
                          <Legend wrapperStyle={{ fontSize: '11px', fontWeight: '700', paddingTop: '6px' }} />
                          <Area type="monotone" dataKey="users" name="New Users" stroke="#0066CC" strokeWidth={2.5} fill="url(#adminUsersGrad)" />
                          <Area type="monotone" dataKey="pets" name="Registered Pets" stroke="#16A34A" strokeWidth={2.5} fill="url(#adminPetsGrad)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="admin-panel-card">
                  <h4 className="admin-panel-title">
                    <span>Revenue Telemetry (Last 6 Months, PKR)</span>
                    <span className="admin-role-chip" style={{ background: '#F0FDF4', color: '#15803D' }}>Real Revenue</span>
                  </h4>
                  <div style={{ height: '215px', width: '100%' }}>
                    {loading ? (
                      <Skeleton width="100%" height="205px" style={{ borderRadius: '10px' }} />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stats.revenueSeries || []} margin={{ top: 8, right: 14, left: -4, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                          <XAxis dataKey="month" tickLine={false} axisLine={false} style={{ fontSize: '11px', fill: '#64748B', fontWeight: '600' }} />
                          <YAxis tickLine={false} axisLine={false} style={{ fontSize: '11px', fill: '#64748B', fontWeight: '600' }} />
                          <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '12px', fontWeight: '700' }} formatter={(value) => `${Number(value || 0).toLocaleString()} PKR`} />
                          <Legend wrapperStyle={{ fontSize: '11px', fontWeight: '700', paddingTop: '6px' }} />
                          <Bar dataKey="StoreSales" name="Store Sales" fill="#EA580C" radius={[5, 5, 0, 0]} maxBarSize={32} />
                          <Bar dataKey="ShelterBookings" name="Shelter Bookings" fill="#0066CC" radius={[5, 5, 0, 0]} maxBarSize={32} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom 2-Column Operations Split: Live Feed + Platform Mix */}
              <div className="admin-bottom-split">
                <div className="admin-panel-card">
                  <h4 className="admin-panel-title">
                    <span>Live Platform Activity</span>
                    <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>Users • Pets • Shelters • Orders</span>
                  </h4>
                  <div className="admin-events-list">
                    {stats.logs && stats.logs.length > 0 ? (
                      stats.logs.map((log, idx) => (
                        <div key={idx} className="admin-event-row">
                          <span style={{ color: '#0F172A', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '7px' }}>
                            {log.type === 'user' ? (
                              <ShieldCheck size={14} color="#16A34A" />
                            ) : log.type === 'shelter' ? (
                              <Calendar size={14} color="#0066CC" />
                            ) : log.type === 'order' ? (
                              <PackageOpen size={14} color="#EA580C" />
                            ) : (
                              <PawPrint size={14} color="#EAB308" />
                            )}
                            <span>{log.message}</span>
                          </span>
                          <span style={{ color: '#64748B', fontSize: '11px', whiteSpace: 'nowrap' }}>
                            {log.time ? new Date(log.time).toLocaleDateString() : 'Recent'}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p style={{ color: '#64748B', fontSize: '12px', textAlign: 'center', padding: '16px 0', margin: 0 }}>
                        No recent platform activity recorded yet.
                      </p>
                    )}
                  </div>
                </div>

                <div className="admin-panel-card">
                  <h4 className="admin-panel-title">
                    <span>Platform Snapshot</span>
                    <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>Live Ratios</span>
                  </h4>
                  <div className="admin-health-bars">
                    {(() => {
                      const totalPetsSafe = Math.max(1, Number(stats.pets) || 0);
                      const marketPct = Math.min(100, Math.round(((Number(stats.listings) || 0) / totalPetsSafe) * 100));
                      const shelterPct = Math.min(100, Math.round(((Number(stats.inShelterPets) || 0) / totalPetsSafe) * 100));
                      const orderTotalSafe = Math.max(1, Number(stats.orders) || 0);
                      const fulfillPct = stats.orders > 0 ? Math.min(100, Math.round(((Number(stats.completedOrders) || 0) / orderTotalSafe) * 100)) : 0;
                      const revTotalSafe = Math.max(1, Number(stats.totalRevenueNum) || 0);
                      const storeRevPct = stats.totalRevenueNum > 0 ? Math.min(100, Math.round(((Number(stats.storeRevenue) || 0) / revTotalSafe) * 100)) : 0;

                      return (
                        <>
                          <div className="admin-health-item">
                            <div className="admin-health-row">
                              <span>Marketplace Listed Pets</span>
                              <span style={{ color: '#0066CC' }}>{stats.listings} / {stats.pets} ({marketPct}%)</span>
                            </div>
                            <div className="admin-health-track">
                              <div className="admin-health-fill" style={{ width: `${marketPct}%`, backgroundColor: '#0066CC' }} />
                            </div>
                          </div>

                          <div className="admin-health-item">
                            <div className="admin-health-row">
                              <span>Pets Currently In Shelter</span>
                              <span style={{ color: '#D97706' }}>{stats.inShelterPets || 0} / {stats.pets} ({shelterPct}%)</span>
                            </div>
                            <div className="admin-health-track">
                              <div className="admin-health-fill" style={{ width: `${shelterPct}%`, backgroundColor: '#EAB308' }} />
                            </div>
                          </div>

                          <div className="admin-health-item">
                            <div className="admin-health-row">
                              <span>Order Fulfillment Rate</span>
                              <span style={{ color: '#16A34A' }}>{stats.completedOrders} / {stats.orders} ({fulfillPct}%)</span>
                            </div>
                            <div className="admin-health-track">
                              <div className="admin-health-fill" style={{ width: `${fulfillPct}%`, backgroundColor: '#16A34A' }} />
                            </div>
                          </div>

                          <div className="admin-health-item">
                            <div className="admin-health-row">
                              <span>Store vs Shelter Revenue Share</span>
                              <span style={{ color: '#EA580C' }}>{storeRevPct}% Store</span>
                            </div>
                            <div className="admin-health-track">
                              <div className="admin-health-fill" style={{ width: `${storeRevPct}%`, backgroundColor: '#EA580C' }} />
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'users' && <AdminUsersManager user={user} />}
          {activeTab === 'pets' && <AdminPetsManager user={user} />}
          {activeTab === 'marketplace' && <AdminMarketplaceManager user={user} />}
          {activeTab === 'shelter' && <AdminSheltersManager user={user} />}
          {activeTab === 'products' && <AdminProductManager user={user} />}
          {activeTab === 'categories' && <AdminCategoryManager user={user} />}
          {activeTab === 'orders' && <AdminOrdersManager user={user} />}
          {activeTab === 'payments' && <AdminPaymentsManager user={user} />}
          {activeTab === 'notifications' && (
            <AdminNotificationsManager
              user={user}
              notifications={adminNotifications}
              onRefreshNotifications={fetchNotifications}
            />
          )}
          {activeTab === 'reports' && <AdminReportsManager user={user} />}
          {activeTab === 'settings' && <AdminSettingsManager user={user} />}
        </main>
      </div>

      <AlertDialog open={isSignoutOpen} onOpenChange={setIsSignoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign Out Confirmation</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to sign out of the Admin Control Panel session?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onLogout}>Sign Out</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
