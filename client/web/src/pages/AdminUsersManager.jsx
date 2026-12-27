import API_URL from '@/config';
import React, { useState, useEffect, useMemo } from 'react';
import { Search, Ban, Trash2, UserCheck, Mail, Phone, MapPin, RefreshCw } from 'lucide-react';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogCancel, AlertDialogAction
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import AdminPagination from '../components/AdminPagination';
import { getAuthHeaders } from '../utils/authHeaders';
import { toast } from '../utils/toast';
import './AdminConsole.css';

const PAGE_SIZE = 6;

export default function AdminUsersManager({ user }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmConfig, setConfirmConfig] = useState(null);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/auth/users`, {
        headers: getAuthHeaders(user)
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(Array.isArray(data) ? data : []);
      } else {
        toast.error('Failed to load users directory.');
      }
    } catch (err) {
      console.error('Error fetching admin users list:', err);
      toast.error('Network error loading users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && (user._id || user.id)) {
      fetchUsers();
    }
  }, [user]);

  const handleUpdateStatus = (targetUserId, newStatus) => {
    setConfirmConfig({
      title: 'Update User Status',
      description: `Are you sure you want to change this user's account status to ${newStatus}?`,
      isDanger: newStatus === 'Suspended' || newStatus === 'Blocked',
      onConfirm: async () => {
        try {
          const response = await fetch(`${API_URL}/api/auth/users/${targetUserId}/status`, {
            method: 'PUT',
            headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ status: newStatus })
          });
          if (response.ok) {
            toast.success(`User status updated to ${newStatus}.`);
            fetchUsers();
          } else {
            const err = await response.json().catch(() => ({}));
            toast.error(err.message || 'Failed to update user status.');
          }
        } catch {
          toast.error('Network error updating user status.');
        }
      }
    });
  };

  const handleChangeRole = (targetUserId, newRole) => {
    setConfirmConfig({
      title: 'Update Platform Role',
      description: `Are you sure you want to change this user's platform role to ${newRole.replace('_', ' ').toUpperCase()}?`,
      isDanger: false,
      onConfirm: async () => {
        try {
          const response = await fetch(`${API_URL}/api/auth/users/${targetUserId}/role`, {
            method: 'PUT',
            headers: getAuthHeaders(user, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ role: newRole })
          });
          if (response.ok) {
            toast.success(`Role updated to ${newRole.replace('_', ' ')}.`);
            fetchUsers();
          } else {
            const err = await response.json().catch(() => ({}));
            toast.error(err.message || 'Failed to update user role.');
          }
        } catch {
          toast.error('Network error updating user role.');
        }
      }
    });
  };

  const handleDeleteUser = (targetUser) => {
    setConfirmConfig({
      title: 'Permanently Delete User',
      description: `WARNING: Permanently delete "${targetUser.name}" (${targetUser.email})? This action cannot be undone.`,
      isDanger: true,
      onConfirm: async () => {
        try {
          const response = await fetch(`${API_URL}/api/auth/users/${targetUser._id}`, {
            method: 'DELETE',
            headers: getAuthHeaders(user)
          });
          if (response.ok) {
            toast.success(`Deleted user "${targetUser.name}".`);
            fetchUsers();
          } else {
            const err = await response.json().catch(() => ({}));
            toast.error(err.message || 'Failed to delete user.');
          }
        } catch {
          toast.error('Network error deleting user.');
        }
      }
    });
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(u => {
      const matchesSearch = !q ||
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone && u.phone.includes(q));
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      const matchesStatus = statusFilter === 'all' || (u.status || 'Active') === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const paginatedUsers = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const counts = useMemo(() => ({
    total: users.length,
    active: users.filter(u => (u.status || 'Active') === 'Active').length,
    providers: users.filter(u => u.role === 'shelter_provider').length,
    suspended: users.filter(u => ['Suspended', 'Blocked'].includes(u.status)).length
  }), [users]);

  const getStatusClass = (statusVal) => {
    const s = statusVal || 'Active';
    if (s === 'Active') return 'badge-success';
    if (s === 'Suspended') return 'badge-warning';
    if (s === 'Blocked') return 'badge-danger';
    if (s === 'Pending Verification') return 'badge-info';
    return 'badge-secondary';
  };

  return (
    <div className="admin-users-container fade-in">
      <div className="admin-header-row">
        <div>
          <h2 className="admin-title">User Accounts Directory</h2>
          <p className="admin-subtitle">Manage registered pet parents, shelter providers, roles, and account status across PetLink.</p>
        </div>

        <div className="admin-summary-pills">
          <span className="admin-stat-pill">Total <strong>{counts.total}</strong></span>
          <span className="admin-stat-pill">Active <strong>{counts.active}</strong></span>
          <span className="admin-stat-pill">Shelters <strong>{counts.providers}</strong></span>
          {counts.suspended > 0 && (
            <span className="admin-stat-pill">Suspended <strong style={{ color: '#DC2626' }}>{counts.suspended}</strong></span>
          )}
          <button type="button" className="admin-outline-btn" onClick={fetchUsers}>
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter and Search controls */}
      <div className="admin-filters-card">
        <div className="search-box-wrapper">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search by full name, email address, or phone..."
            className="admin-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="filters-group-row">
          <div className="filter-item">
            <label htmlFor="admin-role-filter">Role</label>
            <select
              id="admin-role-filter"
              className="admin-native-select"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="all">All Roles</option>
              <option value="user">Pet Parent</option>
              <option value="shelter_provider">Shelter Provider</option>
              <option value="admin">Administrator</option>
            </select>
          </div>

          <div className="filter-item">
            <label htmlFor="admin-status-filter">Status</label>
            <select
              id="admin-status-filter"
              className="admin-native-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
              <option value="Blocked">Blocked</option>
              <option value="Pending Verification">Pending Verification</option>
            </select>
          </div>
        </div>
      </div>

      {/* Compact Scrollable Users Table */}
      <div className="admin-table-wrapper">
        {loading ? (
          <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Skeleton width="36px" height="36px" style={{ borderRadius: '50%', flexShrink: 0 }} />
                <Skeleton width="100%" height="36px" style={{ borderRadius: '8px' }} />
              </div>
            ))}
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Contact</th>
                <th>Platform Role</th>
                <th>Location</th>
                <th>Joined</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedUsers.map(u => {
                const isSelf = String(u._id) === String(user?._id || user?.id);
                return (
                  <tr key={u._id}>
                    <td>
                      <div className="admin-user-cell">
                        <img
                          src={u.profilePic || '/logo/logo.jpeg'}
                          alt={u.name || 'User'}
                          className="admin-avatar-img"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = '/logo/logo.jpeg';
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <span className="user-table-name">{u.name} {isSelf && <span style={{ fontSize: '10px', color: '#0066CC' }}>(You)</span>}</span>
                          <span className="user-table-id">ID: {String(u._id || '').slice(-8)}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="user-contact-item"><Mail size={12} color="#64748B" /> <span>{u.email}</span></div>
                      <div className="user-contact-item"><Phone size={12} color="#64748B" /> <span>{u.phone || 'N/A'}</span></div>
                    </td>
                    <td>
                      <select
                        className="admin-native-select"
                        style={{ padding: '4px 8px', fontSize: '11px' }}
                        value={u.role || 'user'}
                        disabled={isSelf}
                        onChange={(e) => handleChangeRole(u._id, e.target.value)}
                      >
                        <option value="user">User</option>
                        <option value="shelter_provider">Shelter Provider</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td>
                      <div className="user-contact-item">
                        <MapPin size={12} color="#64748B" />
                        <span>{u.city ? `${u.city}, ${u.country || 'PK'}` : 'N/A'}</span>
                      </div>
                    </td>
                    <td>
                      <span className="user-joined-date">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'N/A'}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge-pill ${getStatusClass(u.status)}`}>
                        {u.status || 'Active'}
                      </span>
                    </td>
                    <td>
                      <div className="admin-actions-cell">
                        {(u.status || 'Active') === 'Active' ? (
                          <button
                            type="button"
                            className="action-btn suspend-btn"
                            disabled={isSelf}
                            style={{ opacity: isSelf ? 0.45 : 1 }}
                            onClick={() => handleUpdateStatus(u._id, 'Suspended')}
                            title={isSelf ? 'Cannot suspend own account' : 'Suspend Account'}
                          >
                            <Ban size={13} />
                            <span>Suspend</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="action-btn activate-btn"
                            onClick={() => handleUpdateStatus(u._id, 'Active')}
                            title="Activate Account"
                          >
                            <UserCheck size={13} />
                            <span>Activate</span>
                          </button>
                        )}

                        <button
                          type="button"
                          className="action-btn delete-btn"
                          disabled={isSelf}
                          style={{ opacity: isSelf ? 0.45 : 1 }}
                          onClick={() => handleDeleteUser(u)}
                          title={isSelf ? 'Cannot delete own account' : 'Delete User Permanently'}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '32px', color: '#64748B' }}>
                    No user accounts match your search or filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {!loading && (
        <AdminPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredUsers.length}
          pageSize={PAGE_SIZE}
          itemLabel="users"
          onPageChange={setCurrentPage}
        />
      )}

      <AlertDialog open={confirmConfig !== null} onOpenChange={(open) => { if (!open) setConfirmConfig(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmConfig?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmConfig?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={confirmConfig?.isDanger ? 'danger' : 'primary'}
              onClick={async () => {
                if (confirmConfig?.onConfirm) {
                  await confirmConfig.onConfirm();
                }
                setConfirmConfig(null);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
