import API_URL from '@/config';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  Trash2,
  Building2,
  Star,
  CheckCircle2,
  Ban,
  PackageOpen,
  Bell,
  Send,
  FileText,
  Download,
  ShieldCheck,
  Server,
  PawPrint,
  Check
} from 'lucide-react';
import { getAuthHeaders } from '../utils/authHeaders';
import { toast } from '../utils/toast';
import { Skeleton } from '@/components/ui/Skeleton';
import AdminPagination from '../components/AdminPagination';
import './AdminConsole.css';

const PAGE_SIZE = 6;

/* ============================================================
   1. ADMIN PET PROFILES MANAGER
   ============================================================ */
export function AdminPetsManager({ user }) {
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);

  const fetchPets = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/pets`, { headers: getAuthHeaders(user) });
      if (res.ok) {
        const data = await res.json();
        setPets(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      toast.error('Failed to load pet profiles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPets(); }, [user?._id]);

  const handleStatusChange = async (petId, activeStatus) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/pets/${petId}/status`, {
        method: 'PUT',
        headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ activeStatus })
      });
      if (res.ok) {
        toast.success(`Pet status updated to ${activeStatus.replace(/_/g, ' ')}.`);
        fetchPets();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.message || 'Unable to update pet status.');
      }
    } catch {
      toast.error('Network error updating pet status.');
    }
  };

  const handleDeletePet = async (petId, petName) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/pets/${petId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(user)
      });
      if (res.ok) {
        toast.success(`Removed "${petName}" profile.`);
        setPets(prev => prev.filter(p => p._id !== petId));
      } else {
        toast.error('Failed to delete pet profile.');
      }
    } catch {
      toast.error('Network error deleting pet.');
    }
  };

  const filtered = useMemo(() => {
    return pets.filter(p => {
      const q = search.trim().toLowerCase();
      const matchSearch = !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.breed || '').toLowerCase().includes(q) ||
        (p.species || '').toLowerCase().includes(q) ||
        (p.owner?.name || '').toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || (p.activeStatus || 'ACTIVE') === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [pets, search, statusFilter]);

  useEffect(() => { setCurrentPage(1); }, [search, statusFilter]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginatedPets = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="admin-module-shell fade-in">
      <div className="admin-header-row">
        <div>
          <h2 className="admin-title">Pet Profiles Directory</h2>
          <p className="admin-subtitle">Inspect, moderate status, and manage all registered pets across PetLink.</p>
        </div>
        <div className="admin-summary-pills">
          <span className="admin-stat-pill">Total <strong>{pets.length}</strong></span>
          <span className="admin-stat-pill">In Shelter <strong>{pets.filter(p => p.activeStatus === 'IN_SHELTER').length}</strong></span>
          <button type="button" className="admin-outline-btn" onClick={fetchPets}>
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="admin-filters-card">
        <div className="search-box-wrapper">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="admin-search-input"
            placeholder="Search pet name, breed, species, or owner..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filters-group-row">
          <div className="filter-item">
            <label>Status</label>
            <select className="admin-native-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="FOR_SALE">For Sale</option>
              <option value="FOR_ADOPTION">For Adoption</option>
              <option value="IN_SHELTER">In Shelter</option>
              <option value="LOST">Lost</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
        </div>
      </div>

      <div className="admin-table-wrapper">
        {loading ? (
          <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} width="100%" height="44px" style={{ borderRadius: '10px' }} />)}
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Pet</th>
                <th>Species / Breed</th>
                <th>Owner</th>
                <th>City</th>
                <th>Vaccinated</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedPets.map(p => (
                <tr key={p._id}>
                  <td>
                    <div className="admin-user-cell">
                      <img src={p.image || 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=120'} alt={p.name} className="admin-thumb-sq" />
                      <div>
                        <span className="user-table-name">{p.name}</span>
                        <span className="user-table-id">{p.age} • {p.gender}</span>
                      </div>
                    </div>
                  </td>
                  <td>{p.species} • <strong>{p.breed}</strong></td>
                  <td>
                    <span className="user-table-name" style={{ fontSize: '12px' }}>{p.owner?.name || 'Unknown'}</span>
                    <span className="user-table-id">{p.owner?.email || 'N/A'}</span>
                  </td>
                  <td>{p.city || 'Lahore'}</td>
                  <td>
                    <span className={`status-badge-pill ${p.isVaccinated ? 'badge-success' : 'badge-secondary'}`}>
                      {p.isVaccinated ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td>
                    <select
                      className="admin-native-select"
                      style={{ padding: '4px 8px', fontSize: '11px' }}
                      value={p.activeStatus || 'ACTIVE'}
                      onChange={(e) => handleStatusChange(p._id, e.target.value)}
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="FOR_SALE">FOR SALE</option>
                      <option value="FOR_ADOPTION">FOR ADOPTION</option>
                      <option value="IN_SHELTER">IN SHELTER</option>
                      <option value="LOST">LOST</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                  </td>
                  <td>
                    <button type="button" className="action-btn delete-btn" onClick={() => handleDeletePet(p._id, p.name)} title="Delete Pet Profile">
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '28px', color: '#64748B' }}>No pets match your filters.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {!loading && (
        <AdminPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          itemLabel="pets"
          onPageChange={setCurrentPage}
        />
      )}
    </div>
  );
}

/* ============================================================
   2. ADMIN SHELTERS & BOARDING REQUESTS MANAGER
   ============================================================ */
export function AdminSheltersManager({ user }) {
  const [subTab, setSubTab] = useState('shelters'); // 'shelters' | 'bookings'
  const [shelters, setShelters] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/shelters`, { headers: getAuthHeaders(user) });
      if (res.ok) {
        const data = await res.json();
        setShelters(Array.isArray(data.shelters) ? data.shelters : []);
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
      }
    } catch {
      toast.error('Failed to load shelter operations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [user?._id]);

  const handleShelterStatus = async (id, status) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/shelters/${id}/status`, {
        method: 'PUT',
        headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        toast.success(`Shelter marked as ${status}.`);
        fetchData();
      } else {
        toast.error('Failed to update shelter status.');
      }
    } catch {
      toast.error('Network error updating shelter.');
    }
  };

  const q = search.trim().toLowerCase();
  const filteredShelters = shelters.filter(s => !q || (s.name || '').toLowerCase().includes(q) || (s.city || '').toLowerCase().includes(q) || (s.ownerName || '').toLowerCase().includes(q));
  const filteredBookings = bookings.filter(b => !q || (b.shelterName || '').toLowerCase().includes(q) || (b.petName || '').toLowerCase().includes(q) || (b.ownerName || '').toLowerCase().includes(q));

  useEffect(() => { setCurrentPage(1); }, [subTab, search]);
  const activeList = subTab === 'shelters' ? filteredShelters : filteredBookings;
  const totalPages = Math.max(1, Math.ceil(activeList.length / PAGE_SIZE));
  const paginatedShelters = filteredShelters.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const paginatedBookings = filteredBookings.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="admin-module-shell fade-in">
      <div className="admin-header-row">
        <div>
          <h2 className="admin-title">Shelter Requests & Boarding Oversight</h2>
          <p className="admin-subtitle">Approve or suspend registered shelters and audit live boarding stays.</p>
        </div>
        <div className="admin-summary-pills">
          <div className="admin-sub-tabs">
            <button type="button" className={`admin-sub-tab ${subTab === 'shelters' ? 'active' : ''}`} onClick={() => setSubTab('shelters')}>
              Shelters ({shelters.length})
            </button>
            <button type="button" className={`admin-sub-tab ${subTab === 'bookings' ? 'active' : ''}`} onClick={() => setSubTab('bookings')}>
              Bookings ({bookings.length})
            </button>
          </div>
          <button type="button" className="admin-outline-btn" onClick={fetchData}>
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="admin-filters-card">
        <div className="search-box-wrapper">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="admin-search-input"
            placeholder={subTab === 'shelters' ? 'Search shelter name, city, or provider...' : 'Search booking by pet, owner, or shelter...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="admin-table-wrapper">
        {loading ? (
          <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} width="100%" height="44px" style={{ borderRadius: '10px' }} />)}
          </div>
        ) : subTab === 'shelters' ? (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Shelter</th>
                <th>Provider</th>
                <th>Location</th>
                <th>Capacity</th>
                <th>Rate / Day</th>
                <th>Rating</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedShelters.map(s => (
                <tr key={s.id}>
                  <td>
                    <div className="admin-user-cell">
                      <img src={s.logo || 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=120'} alt={s.name} className="admin-thumb-sq" />
                      <div>
                        <span className="user-table-name">{s.name}</span>
                        <span className="user-table-id">{s.providesPickup ? 'Pickup Enabled' : 'Self Drop-off'}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="user-table-name" style={{ fontSize: '12px' }}>{s.ownerName || 'Provider'}</span>
                    <span className="user-table-id">{s.phone || s.ownerEmail || 'N/A'}</span>
                  </td>
                  <td>{s.city || 'Pakistan'}</td>
                  <td><strong>{s.occupiedSpaces || 0}</strong> / {s.capacity || 10}</td>
                  <td><strong>{Number(s.dailyRate || 0).toLocaleString()} PKR</strong></td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                      <Star size={12} fill={s.reviewCount > 0 ? '#F59E0B' : 'none'} color="#F59E0B" />
                      {s.reviewCount > 0 ? `${Number(s.averageRating).toFixed(1)} (${s.reviewCount})` : 'New'}
                    </span>
                  </td>
                  <td>
                    <span className={`status-badge-pill ${['Active', 'Published'].includes(s.status) ? 'badge-success' : s.status === 'Suspended' ? 'badge-danger' : 'badge-warning'}`}>
                      {s.status || 'Active'}
                    </span>
                  </td>
                  <td>
                    <div className="admin-actions-cell">
                      {!['Active', 'Published'].includes(s.status) ? (
                        <button type="button" className="action-btn activate-btn" onClick={() => handleShelterStatus(s.id, 'Active')}>
                          <CheckCircle2 size={13} />
                          Approve
                        </button>
                      ) : (
                        <button type="button" className="action-btn suspend-btn" onClick={() => handleShelterStatus(s.id, 'Suspended')}>
                          <Ban size={13} />
                          Suspend
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredShelters.length === 0 && (
                <tr><td colSpan="8" style={{ textAlign: 'center', padding: '28px', color: '#64748B' }}>No shelters found.</td></tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Pet</th>
                <th>Owner</th>
                <th>Shelter</th>
                <th>Stay Dates</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {paginatedBookings.map(b => (
                <tr key={b.id}>
                  <td>
                    <div className="admin-user-cell">
                      <img src={b.petImage || 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=120'} alt={b.petName} className="admin-thumb-sq" />
                      <div>
                        <span className="user-table-name">{b.petName || 'Pet'}</span>
                        <span className="user-table-id">{b.petBreed || ''}</span>
                      </div>
                    </div>
                  </td>
                  <td>{b.ownerName || 'Owner'}</td>
                  <td>{b.shelterName || 'Shelter'}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: '11.5px' }}>
                    {b.checkInDate ? new Date(b.checkInDate).toLocaleDateString() : 'N/A'} → {b.checkOutDate ? new Date(b.checkOutDate).toLocaleDateString() : 'N/A'}
                  </td>
                  <td><strong>{Number(b.totalAmount || 0).toLocaleString()} PKR</strong></td>
                  <td>
                    <span className={`status-badge-pill ${(b.paymentStatus || '').toLowerCase() === 'paid' ? 'badge-success' : 'badge-secondary'}`}>
                      {b.paymentStatus || 'Unpaid'} • {b.paymentMethod || 'Cash'}
                    </span>
                  </td>
                  <td>
                    <span className={`status-badge-pill ${['Active', 'Accepted'].includes(b.status) ? 'badge-success' : b.status === 'Pending' ? 'badge-warning' : ['Cancelled', 'Rejected'].includes(b.status) ? 'badge-danger' : 'badge-secondary'}`}>
                      {b.status}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredBookings.length === 0 && (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '28px', color: '#64748B' }}>No shelter bookings recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {!loading && (
        <AdminPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={activeList.length}
          pageSize={PAGE_SIZE}
          itemLabel={subTab === 'shelters' ? 'shelters' : 'bookings'}
          onPageChange={setCurrentPage}
        />
      )}
    </div>
  );
}

/* ============================================================
   3. ADMIN ORDERS QUEUE MANAGER
   ============================================================ */
export function AdminOrdersManager({ user }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/orders`, { headers: getAuthHeaders(user) });
      if (res.ok) {
        const data = await res.json();
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      }
    } catch {
      toast.error('Failed to load orders queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchOrders(); }, [user?._id]);

  const handleUpdateOrder = async (orderId, nextStatus) => {
    try {
      const res = await fetch(`${API_URL}/api/admin/orders/${orderId}/status`, {
        method: 'PUT',
        headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) {
        toast.success(`Order status updated to ${nextStatus.replace('_', ' ')} and customer notified.`);
        fetchOrders();
      } else {
        toast.error('Could not update order status.');
      }
    } catch {
      toast.error('Network error updating order.');
    }
  };

  const filtered = orders.filter(o => {
    const q = search.trim().toLowerCase();
    const matchQ = !q ||
      String(o.id).toLowerCase().includes(q) ||
      (o.customerName || o.accountName || '').toLowerCase().includes(q) ||
      (o.customerEmail || '').toLowerCase().includes(q);
    const matchS = statusFilter === 'all' || (o.status || '').toLowerCase() === statusFilter;
    return matchQ && matchS;
  });

  useEffect(() => { setCurrentPage(1); }, [search, statusFilter]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginatedOrders = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="admin-module-shell fade-in">
      <div className="admin-header-row">
        <div>
          <h2 className="admin-title">E-Commerce Orders Queue</h2>
          <p className="admin-subtitle">Manage fulfillment status for Safepay and Cash on Delivery store orders.</p>
        </div>
        <div className="admin-summary-pills">
          <span className="admin-stat-pill">Total Orders <strong>{orders.length}</strong></span>
          <button type="button" className="admin-outline-btn" onClick={fetchOrders}>
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="admin-filters-card">
        <div className="search-box-wrapper">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="admin-search-input"
            placeholder="Search order ID, customer name, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filters-group-row">
          <div className="filter-item">
            <label>Order Status</label>
            <select className="admin-native-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Orders</option>
              <option value="pending">Pending</option>
              <option value="confirmed_cod">COD Confirmed</option>
              <option value="paid">Paid</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      <div className="admin-table-wrapper">
        {loading ? (
          <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} width="100%" height="44px" style={{ borderRadius: '10px' }} />)}
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order Ref</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Date</th>
                <th>Fulfillment Status</th>
              </tr>
            </thead>
            <tbody>
              {paginatedOrders.map(o => {
                const itemsList = Array.isArray(o.items) ? o.items : [];
                return (
                  <tr key={o.id}>
                    <td><strong>#{String(o.id).slice(0, 8).toUpperCase()}</strong></td>
                    <td>
                      <span className="user-table-name" style={{ fontSize: '12.5px' }}>{o.customerName || o.accountName || 'Customer'}</span>
                      <span className="user-table-id">{o.customerEmail || o.accountPhone || 'N/A'}</span>
                    </td>
                    <td>{itemsList.length} item(s){itemsList[0]?.name ? ` • ${itemsList[0].name}` : ''}</td>
                    <td><strong>{Number(o.amount || 0).toLocaleString()} {o.currency || 'PKR'}</strong></td>
                    <td>
                      <span className="status-badge-pill badge-info">{(o.paymentMethod || 'safepay').toUpperCase()}</span>
                    </td>
                    <td className="user-joined-date">{o.createdAt ? new Date(o.createdAt).toLocaleDateString() : 'N/A'}</td>
                    <td>
                      <select
                        className="admin-native-select"
                        style={{ padding: '4px 8px', fontSize: '11.5px' }}
                        value={(o.status || 'pending').toLowerCase()}
                        onChange={(e) => handleUpdateOrder(o.id, e.target.value)}
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed_cod">COD Confirmed</option>
                        <option value="paid">Paid</option>
                        <option value="processing">Processing</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '28px', color: '#64748B' }}>No store orders found.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {!loading && (
        <AdminPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          itemLabel="orders"
          onPageChange={setCurrentPage}
        />
      )}
    </div>
  );
}

/* ============================================================
   4. ADMIN PAYMENTS & REVENUE LEDGER
   ============================================================ */
export function AdminPaymentsManager({ user }) {
  const [summary, setSummary] = useState({ paidTotal: 0, pendingTotal: 0, storeTotal: 0, shelterTotal: 0, safepayTotal: 0 });
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/payments`, { headers: getAuthHeaders(user) });
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary || summary);
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      }
    } catch {
      toast.error('Failed to load payments ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPayments(); }, [user?._id]);

  const filtered = transactions.filter(t => {
    const q = search.trim().toLowerCase();
    return !q || (t.customer || '').toLowerCase().includes(q) || (t.source || '').toLowerCase().includes(q) || (t.method || '').toLowerCase().includes(q);
  });

  useEffect(() => { setCurrentPage(1); }, [search]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginatedTx = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="admin-module-shell fade-in">
      <div className="admin-header-row">
        <div>
          <h2 className="admin-title">Payments & Revenue Ledger</h2>
          <p className="admin-subtitle">Unified financial telemetry across Store Orders and Shelter Boarding stays.</p>
        </div>
        <button type="button" className="admin-outline-btn" onClick={fetchPayments}>
          <RefreshCw size={13} />
          <span>Refresh Ledger</span>
        </button>
      </div>

      {/* Unified Sleek 4-Column Financial Ribbon (replaces 4 boxy cards) */}
      <div className="admin-metrics-ribbon cols-4">
        <div className="admin-ribbon-cell" style={{ cursor: 'default' }}>
          <div className="admin-ribbon-top">
            <span className="admin-ribbon-label">Collected Revenue</span>
            <span className="admin-ribbon-dot" style={{ backgroundColor: '#16A34A' }} />
          </div>
          <div className="admin-ribbon-value" style={{ color: '#15803D' }}>{Number(summary.paidTotal || 0).toLocaleString()} PKR</div>
          <div className="admin-ribbon-sub">Confirmed paid total</div>
        </div>

        <div className="admin-ribbon-cell" style={{ cursor: 'default' }}>
          <div className="admin-ribbon-top">
            <span className="admin-ribbon-label">Safepay Online</span>
            <span className="admin-ribbon-dot" style={{ backgroundColor: '#0066CC' }} />
          </div>
          <div className="admin-ribbon-value" style={{ color: '#0066CC' }}>{Number(summary.safepayTotal || 0).toLocaleString()} PKR</div>
          <div className="admin-ribbon-sub">Card, Bank & Wallet</div>
        </div>

        <div className="admin-ribbon-cell" style={{ cursor: 'default' }}>
          <div className="admin-ribbon-top">
            <span className="admin-ribbon-label">Store Orders Volume</span>
            <span className="admin-ribbon-dot" style={{ backgroundColor: '#EA580C' }} />
          </div>
          <div className="admin-ribbon-value">{Number(summary.storeTotal || 0).toLocaleString()} PKR</div>
          <div className="admin-ribbon-sub">E-Commerce checkout</div>
        </div>

        <div className="admin-ribbon-cell" style={{ cursor: 'default' }}>
          <div className="admin-ribbon-top">
            <span className="admin-ribbon-label">Shelter Volume</span>
            <span className="admin-ribbon-dot" style={{ backgroundColor: '#EAB308' }} />
          </div>
          <div className="admin-ribbon-value">{Number(summary.shelterTotal || 0).toLocaleString()} PKR</div>
          <div className="admin-ribbon-sub">Boarding reservations</div>
        </div>
      </div>

      <div className="admin-filters-card">
        <div className="search-box-wrapper">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="admin-search-input"
            placeholder="Filter by customer, payment source, or method (Safepay / COD / Cash)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="admin-table-wrapper">
        {loading ? (
          <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} width="100%" height="40px" style={{ borderRadius: '10px' }} />)}
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Source</th>
                <th>Customer</th>
                <th>Method</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTx.map(tx => (
                <tr key={`${tx.source}-${tx.id}`}>
                  <td><strong>{String(tx.reference || '').slice(0, 14)}</strong></td>
                  <td>{tx.source}</td>
                  <td>{tx.customer}</td>
                  <td><span className="status-badge-pill badge-info">{tx.method}</span></td>
                  <td><strong>{Number(tx.amount || 0).toLocaleString()} {tx.currency}</strong></td>
                  <td>
                    <span className={`status-badge-pill ${tx.paid ? 'badge-success' : ['Cancelled', 'Rejected'].includes(tx.status) ? 'badge-danger' : 'badge-warning'}`}>
                      {tx.status}
                    </span>
                  </td>
                  <td className="user-joined-date">{tx.createdAt ? new Date(tx.createdAt).toLocaleDateString() : 'N/A'}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '28px', color: '#64748B' }}>No transactions found.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {!loading && (
        <AdminPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          itemLabel="transactions"
          onPageChange={setCurrentPage}
        />
      )}
    </div>
  );
}

/* ============================================================
   5. ADMIN NOTIFICATIONS & PLATFORM BROADCAST
   ============================================================ */
export function AdminNotificationsManager({ user, notifications = [], onRefreshNotifications }) {
  const [targetRole, setTargetRole] = useState('all');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleBroadcast = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.warning('Please enter both a broadcast title and message.');
      return;
    }
    setSending(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/notifications/broadcast`, {
        method: 'POST',
        headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ targetRole, title: title.trim(), message: message.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(data.message || 'Broadcast sent!');
        setTitle('');
        setMessage('');
        if (onRefreshNotifications) onRefreshNotifications();
      } else {
        toast.error(data.message || 'Failed to send broadcast.');
      }
    } catch {
      toast.error('Network error sending broadcast.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="admin-module-shell fade-in">
      <div className="admin-header-row">
        <div>
          <h2 className="admin-title">Notifications & Platform Broadcast</h2>
          <p className="admin-subtitle">Send real-time announcements to Pet Parents or Shelter Providers and monitor admin alerts.</p>
        </div>
      </div>

      <div className="admin-split-2col">
        <div className="admin-panel-card">
          <h3 className="admin-panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}><Send size={15} color="#0066CC" /> Send Broadcast Notification</span>
          </h3>
          <form onSubmit={handleBroadcast}>
            <div className="admin-form-field">
              <label>Target Audience</label>
              <select className="admin-form-input" value={targetRole} onChange={(e) => setTargetRole(e.target.value)}>
                <option value="all">All Registered Accounts</option>
                <option value="user">Pet Parents Only</option>
                <option value="shelter_provider">Shelter Providers Only</option>
              </select>
            </div>
            <div className="admin-form-field">
              <label>Notification Title</label>
              <input
                type="text"
                className="admin-form-input"
                placeholder="e.g. New Verified Shelters Live in Lahore!"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="admin-form-field">
              <label>Announcement Message</label>
              <textarea
                className="admin-form-textarea"
                rows={4}
                placeholder="Write a concise update for your users..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
            <button type="submit" className="admin-primary-btn" disabled={sending}>
              <Send size={14} />
              <span>{sending ? 'Sending...' : 'Deliver Broadcast'}</span>
            </button>
          </form>
        </div>

        <div className="admin-panel-card">
          <h3 className="admin-panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}><Bell size={15} color="#0066CC" /> Recent Admin Alerts ({notifications.length})</span>
            {onRefreshNotifications && (
              <button type="button" className="admin-outline-btn" style={{ padding: '4px 9px', fontSize: '11px' }} onClick={onRefreshNotifications}>
                <RefreshCw size={12} /> Refresh
              </button>
            )}
          </h3>
          <div className="admin-events-list" style={{ maxHeight: '320px' }}>
            {notifications.length === 0 ? (
              <p style={{ color: '#64748B', fontSize: '12.5px', textAlign: 'center', padding: '24px 0' }}>No notifications logged yet.</p>
            ) : (
              notifications.map((n, i) => (
                <div key={n.id || i} className="admin-event-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '3px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <strong style={{ color: '#0F172A' }}>{n.title}</strong>
                    <span style={{ color: '#94A3B8', fontSize: '11px' }}>{n.createdAt ? new Date(n.createdAt).toLocaleDateString() : 'Recent'}</span>
                  </div>
                  <span style={{ color: '#475569' }}>{n.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   6. ADMIN ANALYTICS REPORTS & CSV EXPORT
   ============================================================ */
export function AdminReportsManager({ user }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/reports`, { headers: getAuthHeaders(user) });
      if (res.ok) {
        setReport(await res.json());
      }
    } catch {
      toast.error('Failed to generate platform report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchReport(); }, [user?._id]);

  const handleExportCsv = () => {
    if (!report) return;
    const lines = ['Section,Category,Count,Amount_PKR'];
    (report.usersByRole || []).forEach(r => lines.push(`Users,${r.label},${r.count},0`));
    (report.petsBySpecies || []).forEach(r => lines.push(`PetsBySpecies,${r.label},${r.count},0`));
    (report.petsByStatus || []).forEach(r => lines.push(`PetsByStatus,${r.label},${r.count},0`));
    (report.ordersSummary || []).forEach(r => lines.push(`Orders,${r.status},${r.count},${r.total || 0}`));
    (report.bookingsSummary || []).forEach(r => lines.push(`ShelterBookings,${r.status},${r.count},${r.total || 0}`));

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `petlink-admin-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV summary report downloaded!');
  };

  return (
    <div className="admin-module-shell fade-in">
      <div className="admin-header-row">
        <div>
          <h2 className="admin-title">Platform Reports & Moderation</h2>
          <p className="admin-subtitle">Live database aggregations across users, pets, orders, and shelter stays.</p>
        </div>
        <div className="admin-summary-pills">
          <button type="button" className="admin-outline-btn" onClick={fetchReport}><RefreshCw size={13} /> Refresh</button>
          <button type="button" className="admin-primary-btn" onClick={handleExportCsv} disabled={!report}>
            <Download size={14} /> Export CSV Report
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
          <Skeleton width="100%" height="200px" style={{ borderRadius: '14px' }} />
          <Skeleton width="100%" height="200px" style={{ borderRadius: '14px' }} />
        </div>
      ) : (
        <div className="admin-split-2col">
          <div className="admin-panel-card">
            <h3 className="admin-panel-title"><span>Users by Platform Role</span><FileText size={15} color="#0066CC" /></h3>
            <div className="admin-breakdown-list">
              {(report?.usersByRole || []).map(r => (
                <div key={r.label} className="admin-breakdown-row">
                  <span style={{ textTransform: 'capitalize' }}>{String(r.label).replace('_', ' ')}</span>
                  <strong style={{ color: '#0066CC' }}>{r.count}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="admin-panel-card">
            <h3 className="admin-panel-title"><span>Pets by Active Status</span><PawPrint size={15} color="#EAB308" /></h3>
            <div className="admin-breakdown-list">
              {(report?.petsByStatus || []).map(r => (
                <div key={r.label} className="admin-breakdown-row">
                  <span>{String(r.label).replace(/_/g, ' ')}</span>
                  <strong style={{ color: '#0066CC' }}>{r.count}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="admin-panel-card">
            <h3 className="admin-panel-title"><span>Store Orders Breakdown</span><PackageOpen size={15} color="#16A34A" /></h3>
            <div className="admin-breakdown-list">
              {(report?.ordersSummary || []).length === 0 ? (
                <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>No store orders recorded yet.</p>
              ) : (
                report.ordersSummary.map(o => (
                  <div key={o.status} className="admin-breakdown-row">
                    <span style={{ textTransform: 'capitalize' }}>{String(o.status).replace('_', ' ')} ({o.count})</span>
                    <strong>{Number(o.total || 0).toLocaleString()} PKR</strong>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="admin-panel-card">
            <h3 className="admin-panel-title"><span>Shelter Bookings Breakdown</span><Building2 size={15} color="#D97706" /></h3>
            <div className="admin-breakdown-list">
              {(report?.bookingsSummary || []).length === 0 ? (
                <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>No shelter bookings recorded yet.</p>
              ) : (
                report.bookingsSummary.map(b => (
                  <div key={b.status} className="admin-breakdown-row">
                    <span>{b.status} ({b.count})</span>
                    <strong>{Number(b.total || 0).toLocaleString()} PKR</strong>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   7. ADMIN PLATFORM SETTINGS & SYSTEM HEALTH
   ============================================================ */
export function AdminSettingsManager({ user }) {
  const [sysStatus, setSysStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/admin/system-status`, { headers: getAuthHeaders(user) });
      if (res.ok) setSysStatus(await res.json());
    } catch {
      toast.error('Could not check system status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchStatus(); }, [user?._id]);

  return (
    <div className="admin-module-shell fade-in">
      <div className="admin-header-row">
        <div>
          <h2 className="admin-title">Administrator Settings & System Health</h2>
          <p className="admin-subtitle">Verify live infrastructure connections and active administrator credentials.</p>
        </div>
        <button type="button" className="admin-outline-btn" onClick={fetchStatus}>
          <RefreshCw size={13} /> Recheck Health
        </button>
      </div>

      <div className="admin-split-2col">
        <div className="admin-panel-card">
          <h3 className="admin-panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}><ShieldCheck size={16} color="#0066CC" /> Administrator Account</span>
          </h3>
          <div className="admin-breakdown-list">
            <div className="admin-breakdown-row"><span>Name</span><strong>{user?.name || 'Admin'}</strong></div>
            <div className="admin-breakdown-row"><span>Email</span><strong>{user?.email || 'N/A'}</strong></div>
            <div className="admin-breakdown-row"><span>Role</span><span className="admin-role-chip">Administrator</span></div>
            <div className="admin-breakdown-row"><span>Auth Mode</span><span className="status-badge-pill badge-success">JWT Bearer Active</span></div>
          </div>
        </div>

        <div className="admin-panel-card">
          <h3 className="admin-panel-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}><Server size={16} color="#0066CC" /> Connected Services Health</span>
          </h3>
          {loading ? (
            <Skeleton width="100%" height="140px" style={{ borderRadius: '10px' }} />
          ) : (
            <div className="admin-breakdown-list">
              <div className="admin-breakdown-row">
                <span>Primary Database</span>
                <span className="status-badge-pill badge-success"><Check size={11} style={{ marginRight: '3px' }} /> {sysStatus?.database || 'Connected'}</span>
              </div>
              <div className="admin-breakdown-row">
                <span>Cloudinary Media CDN</span>
                <span className={`status-badge-pill ${sysStatus?.cloudinaryConfigured ? 'badge-success' : 'badge-warning'}`}>
                  {sysStatus?.cloudinaryConfigured ? 'Configured' : 'Not Set'}
                </span>
              </div>
              <div className="admin-breakdown-row">
                <span>Safepay Pakistan ({sysStatus?.safepayEnv || 'sandbox'})</span>
                <span className={`status-badge-pill ${sysStatus?.safepayConfigured ? 'badge-success' : 'badge-warning'}`}>
                  {sysStatus?.safepayConfigured ? 'Active' : 'Missing Keys'}
                </span>
              </div>
              <div className="admin-breakdown-row">
                <span>TomTom Vet Discovery API</span>
                <span className={`status-badge-pill ${sysStatus?.tomtomConfigured ? 'badge-success' : 'badge-warning'}`}>
                  {sysStatus?.tomtomConfigured ? 'Active' : 'OSM Fallback'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
