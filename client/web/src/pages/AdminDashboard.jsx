import API_URL from '@/config';
import React, { useState, useEffect, useRef } from 'react';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import {
  Users, PawPrint, HeartHandshake, FileText, ShoppingBag, FolderOpen,
  CreditCard, Bell, BellOff, LogOut, Search, TrendingUp, DollarSign, Calendar,
  Activity, Sliders, CheckCircle, PackageOpen, LayoutDashboard, PlusCircle,
  AlertCircle, ShieldCheck, Menu, X, ChevronDown, ChevronRight, RefreshCw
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
import './Dashboard.css';
import './AdminConsole.css';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogCancel, AlertDialogAction
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/Skeleton';

const userChartData = [
  { month: 'Jan', buyers: 45, sellers: 12 },
  { month: 'Feb', buyers: 85, sellers: 28 },
  { month: 'Mar', buyers: 150, sellers: 46 },
  { month: 'Apr', buyers: 220, sellers: 68 },
  { month: 'May', buyers: 310, sellers: 92 },
  { month: 'Jun', buyers: 420, sellers: 135 }
];

const revenueChartData = [
  { month: 'Jan', StoreSales: 8000, ShelterBookings: 2500 },
  { month: 'Feb', StoreSales: 15000, ShelterBookings: 4500 },
  { month: 'Mar', StoreSales: 24000, ShelterBookings: 8000 },
  { month: 'Apr', StoreSales: 35000, ShelterBookings: 12000 },
  { month: 'May', StoreSales: 52000, ShelterBookings: 17500 },
  { month: 'Jun', StoreSales: 73000, ShelterBookings: 24000 }
];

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
    listings: 0,
    products: 0,
    orders: 0,
    revenue: '0 PKR',
    bookings: 0,
    pendingOrders: 0,
    completedOrders: 0,
    notifications: 0,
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
              <img src={user?.profilePic || '/logo/logo.jpeg'} alt="Admin" className="dash-user-avatar" />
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
              <div className="admin-hero-bar">
                <div>
                  <h2 className="admin-hero-title">Administrator Overview Panel</h2>
                  <p className="admin-hero-sub">Real-time platform metrics, operations shortcuts, and live activity across PetLink.</p>
                </div>
                <div className="admin-summary-pills">
                  <span className="admin-role-chip">Live Database Sync</span>
                  <button type="button" className="admin-outline-btn" onClick={fetchAnalytics}>
                    <RefreshCw size={13} />
                    <span>Refresh Stats</span>
                  </button>
                </div>
              </div>

              {/* 8 Clickable KPI Metric Cards */}
              {loading ? (
                <div className="admin-kpi-grid">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div key={idx} className="admin-kpi-card" style={{ cursor: 'default' }}>
                      <Skeleton width="40px" height="40px" style={{ borderRadius: '11px', flexShrink: 0 }} />
                      <div style={{ flex: 1 }}>
                        <Skeleton width="80px" height="11px" style={{ marginBottom: '6px' }} />
                        <Skeleton width="55px" height="18px" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="admin-kpi-grid">
                  <button type="button" className="admin-kpi-card" onClick={() => setActiveTab('users')}>
                    <div className="admin-kpi-icon" style={{ color: 'var(--color-primary)', backgroundColor: 'rgba(0, 102, 204, 0.08)' }}>
                      <Users size={20} />
                    </div>
                    <div>
                      <div className="admin-kpi-label">Total Users</div>
                      <div className="admin-kpi-val">{stats.users}</div>
                      <span className="admin-kpi-meta" style={{ color: '#16A34A' }}><TrendingUp size={10} /> Live DB</span>
                    </div>
                  </button>

                  <button type="button" className="admin-kpi-card" onClick={() => setActiveTab('pets')}>
                    <div className="admin-kpi-icon" style={{ color: '#EAB308', backgroundColor: 'rgba(234, 179, 8, 0.12)' }}>
                      <PawPrint size={20} />
                    </div>
                    <div>
                      <div className="admin-kpi-label">Total Pets</div>
                      <div className="admin-kpi-val">{stats.pets}</div>
                      <span className="admin-kpi-meta" style={{ color: '#16A34A' }}><TrendingUp size={10} /> Registered</span>
                    </div>
                  </button>

                  <button type="button" className="admin-kpi-card" onClick={() => setActiveTab('marketplace')}>
                    <div className="admin-kpi-icon" style={{ color: '#8B5CF6', backgroundColor: 'rgba(139, 92, 246, 0.1)' }}>
                      <HeartHandshake size={20} />
                    </div>
                    <div>
                      <div className="admin-kpi-label">Marketplace</div>
                      <div className="admin-kpi-val">{stats.listings}</div>
                      <span className="admin-kpi-meta" style={{ color: '#64748B' }}>Active listings</span>
                    </div>
                  </button>

                  <button type="button" className="admin-kpi-card" onClick={() => setActiveTab('products')}>
                    <div className="admin-kpi-icon" style={{ color: '#EC4899', backgroundColor: 'rgba(236, 72, 153, 0.1)' }}>
                      <ShoppingBag size={20} />
                    </div>
                    <div>
                      <div className="admin-kpi-label">Store Products</div>
                      <div className="admin-kpi-val">{stats.products}</div>
                      <span className="admin-kpi-meta" style={{ color: '#64748B' }}>Catalog items</span>
                    </div>
                  </button>

                  <button type="button" className="admin-kpi-card" onClick={() => setActiveTab('payments')}>
                    <div className="admin-kpi-icon" style={{ color: '#10B981', backgroundColor: 'rgba(16, 185, 129, 0.1)' }}>
                      <DollarSign size={20} />
                    </div>
                    <div>
                      <div className="admin-kpi-label">Total Revenue</div>
                      <div className="admin-kpi-val" style={{ fontSize: '16px' }}>{stats.revenue}</div>
                      <span className="admin-kpi-meta" style={{ color: '#16A34A' }}>Store + Shelter</span>
                    </div>
                  </button>

                  <button type="button" className="admin-kpi-card" onClick={() => setActiveTab('shelter')}>
                    <div className="admin-kpi-icon" style={{ color: '#3B82F6', backgroundColor: 'rgba(59, 130, 246, 0.1)' }}>
                      <Calendar size={20} />
                    </div>
                    <div>
                      <div className="admin-kpi-label">Shelter Bookings</div>
                      <div className="admin-kpi-val">{stats.bookings}</div>
                      <span className="admin-kpi-meta" style={{ color: '#64748B' }}>{stats.shelters || 0} shelters</span>
                    </div>
                  </button>

                  <button type="button" className="admin-kpi-card" onClick={() => setActiveTab('orders')}>
                    <div className="admin-kpi-icon" style={{ color: '#EF4444', backgroundColor: 'rgba(239, 68, 68, 0.1)' }}>
                      <Activity size={20} />
                    </div>
                    <div>
                      <div className="admin-kpi-label">Pending Orders</div>
                      <div className="admin-kpi-val">{stats.pendingOrders}</div>
                      <span className="admin-kpi-meta" style={{ color: '#EF4444' }}><AlertCircle size={10} /> Needs fulfillment</span>
                    </div>
                  </button>

                  <button type="button" className="admin-kpi-card" onClick={() => setActiveTab('orders')}>
                    <div className="admin-kpi-icon" style={{ color: '#059669', backgroundColor: 'rgba(5, 150, 105, 0.1)' }}>
                      <CheckCircle size={20} />
                    </div>
                    <div>
                      <div className="admin-kpi-label">Completed Orders</div>
                      <div className="admin-kpi-val">{stats.completedOrders}</div>
                      <span className="admin-kpi-meta" style={{ color: '#059669' }}>Paid / Dispatched</span>
                    </div>
                  </button>
                </div>
              )}

              {/* Working Quick Launchers */}
              <div className="admin-launchers-card">
                <h3 className="admin-launchers-title">
                  <Sliders size={15} color="var(--color-primary)" />
                  <span>Operations Quick Launchers</span>
                </h3>
                <div className="admin-launchers-row">
                  <button type="button" className="admin-launcher-btn" onClick={() => setActiveTab('users')}>
                    <Users size={14} color="#0066CC" /> Verify Accounts
                  </button>
                  <button type="button" className="admin-launcher-btn" onClick={() => setActiveTab('products')}>
                    <PlusCircle size={14} color="#0066CC" /> Manage Products
                  </button>
                  <button type="button" className="admin-launcher-btn" onClick={() => setActiveTab('categories')}>
                    <FolderOpen size={14} color="#0066CC" /> Manage Categories
                  </button>
                  <button type="button" className="admin-launcher-btn" onClick={() => setActiveTab('orders')}>
                    <PackageOpen size={14} color="#0066CC" /> Orders Queue
                  </button>
                  <button type="button" className="admin-launcher-btn" onClick={() => setActiveTab('shelter')}>
                    <Calendar size={14} color="#0066CC" /> Review Shelters
                  </button>
                  <button type="button" className="admin-launcher-btn" onClick={() => setActiveTab('notifications')}>
                    <Bell size={14} color="#0066CC" /> Send Broadcast
                  </button>
                  <button type="button" className="admin-launcher-btn" onClick={() => setActiveTab('reports')}>
                    <FileText size={14} color="#0066CC" /> Export Reports
                  </button>
                </div>
              </div>

              {/* Analytics Charts */}
              <div className="admin-charts-grid">
                <div className="admin-panel-card">
                  <h4 className="admin-panel-title">Monthly Users & Activity Telemetry</h4>
                  <div style={{ height: '200px', width: '100%' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={userChartData} margin={{ top: 5, right: 16, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                        <XAxis dataKey="month" tickLine={false} axisLine={false} style={{ fontSize: '11px', fill: 'var(--color-muted)', fontWeight: '600' }} />
                        <YAxis tickLine={false} axisLine={false} style={{ fontSize: '11px', fill: 'var(--color-muted)', fontWeight: '600' }} />
                        <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid var(--color-border)', fontSize: '12px', fontWeight: '700' }} />
                        <Legend wrapperStyle={{ fontSize: '11px', fontWeight: '700', paddingTop: '6px' }} />
                        <Line type="monotone" dataKey="buyers" name="Pet Parents" stroke="#0066CC" strokeWidth={2.5} dot={{ r: 3.5 }} />
                        <Line type="monotone" dataKey="sellers" name="Providers" stroke="#2ECC71" strokeWidth={2.5} dot={{ r: 3.5 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="admin-panel-card">
                  <h4 className="admin-panel-title">Revenue & Sales Analytics (PKR)</h4>
                  <div style={{ height: '200px', width: '100%' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={revenueChartData} margin={{ top: 5, right: 16, left: -4, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                        <XAxis dataKey="month" tickLine={false} axisLine={false} style={{ fontSize: '11px', fill: 'var(--color-muted)', fontWeight: '600' }} />
                        <YAxis tickLine={false} axisLine={false} style={{ fontSize: '11px', fill: 'var(--color-muted)', fontWeight: '600' }} />
                        <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid var(--color-border)', fontSize: '12px', fontWeight: '700' }} formatter={(value) => `${value.toLocaleString()} PKR`} />
                        <Legend wrapperStyle={{ fontSize: '11px', fontWeight: '700', paddingTop: '6px' }} />
                        <Bar dataKey="StoreSales" name="Store Sales" fill="#EA580C" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="ShelterBookings" name="Shelter Bookings" fill="#0066CC" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Recent Live Platform Events */}
              <div className="admin-panel-card">
                <h4 className="admin-panel-title">
                  <span>Live Platform Events Log</span>
                  <span style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>Latest database activity</span>
                </h4>
                <div className="admin-events-list">
                  {stats.logs && stats.logs.length > 0 ? (
                    stats.logs.map((log, idx) => (
                      <div key={idx} className="admin-event-row">
                        <span style={{ color: '#0F172A', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '7px' }}>
                          {log.type === 'user' ? (
                            <ShieldCheck size={14} color="#16A34A" />
                          ) : (
                            <PawPrint size={14} color="#EAB308" />
                          )}
                          <span>{log.message}</span>
                        </span>
                        <span style={{ color: '#64748B', fontSize: '11px', whiteSpace: 'nowrap' }}>
                          {log.time ? new Date(log.time).toLocaleString() : 'Recent'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p style={{ color: '#64748B', fontSize: '12px', textAlign: 'center', padding: '12px 0', margin: 0 }}>
                      No recent platform events recorded.
                    </p>
                  )}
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
