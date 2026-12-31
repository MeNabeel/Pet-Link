import API_URL from '@/config';
import React, { useState, useEffect } from 'react';
import { Plus, Search, Eye, Pencil, Trash2, ShieldCheck, Heart, User, PawPrint, Activity } from 'lucide-react';
import './MyPets.css';
import PetImage from '../components/PetImage';
import { 
  AlertDialog, AlertDialogContent, AlertDialogHeader, 
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, 
  AlertDialogCancel, AlertDialogAction 
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { getAuthHeaders } from '../utils/authHeaders';
import { toast } from '../utils/toast';

export default function MyPets({ user, onViewDetails, onAddPet, onEditPet, onDeletePet }) {
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [deletePetId, setDeletePetId] = useState(null);

  const fetchPets = async () => {
    try {
      const response = await fetch(`${API_URL}/api/pets/owner/${user._id}`);
      const data = await response.json();
      if (response.ok) {
        setPets(data);
      }
    } catch (err) {
      console.error('Error fetching pets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && user._id) {
      fetchPets();
      window.addEventListener('petlink_pets_updated', fetchPets);
      return () => window.removeEventListener('petlink_pets_updated', fetchPets);
    }
  }, [user]);

  const handleDeleteClick = (e, pet) => {
    e.stopPropagation();
    if ((pet.activeStatus || '').toUpperCase() === 'IN_SHELTER') {
      toast.warning('This pet currently has an active shelter stay and cannot be deleted until the stay ends.', 'In Shelter');
      return;
    }
    setDeletePetId(pet._id);
  };

  const proceedDelete = async () => {
    if (!deletePetId) return;
    try {
      const response = await fetch(`${API_URL}/api/pets/${deletePetId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(user)
      });
      if (response.ok) {
        toast.success('Pet profile deleted.');
        fetchPets();
        if (onDeletePet) onDeletePet(deletePetId);
      } else {
        const errData = await response.json().catch(() => ({}));
        toast.error(errData.message || 'Failed to delete pet profile.');
      }
    } catch (err) {
      console.error("Delete pet error:", err);
      toast.error('Network error deleting pet profile.');
    } finally {
      setDeletePetId(null);
    }
  };

  const filteredPets = pets.filter(p => 
    (p.name || '').toLowerCase().includes(searchQuery.toLowerCase()) || 
    (p.breed || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="pets-container fade-in">
      
      {/* Top Header Bar */}
      <div className="pets-header">
        <div className="pets-title-area">
          <h2 className="pets-title">Your Furry Family</h2>
          <span className="pets-subtitle">Manage profiles, health records, and vaccination cards.</span>
        </div>

        <div className="pets-actions-row">
          <div className="input-wrapper" style={{ margin: 0 }}>
            <Search className="input-icon-left" size={16} />
            <input 
              type="text" 
              className="pets-search-input" 
              placeholder="Search companion name or breed..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button className="pets-btn-add" onClick={onAddPet}>
            <Plus size={16} style={{ flexShrink: 0 }} />
            <span className="btn-add-text">Add Pet</span>
          </button>
        </div>
      </div>

      {/* Grid Display */}
      {loading ? (
        <div className="pets-grid">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="pet-card">
              <Skeleton width="100%" height="160px" style={{ borderRadius: '12px 12px 0 0' }} />
              <div className="pet-card-content" style={{ padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div>
                    <Skeleton width="100px" height="14px" style={{ marginBottom: '6px' }} />
                    <Skeleton width="120px" height="11px" />
                  </div>
                  <Skeleton width="50px" height="18px" style={{ borderRadius: '6px' }} />
                </div>
                <Skeleton width="100%" height="12px" style={{ marginBottom: '6px' }} />
                <Skeleton width="90px" height="12px" style={{ marginBottom: '14px' }} />
                <div style={{ display: 'flex', gap: '8px' }}>
                  <Skeleton width="80px" height="28px" style={{ borderRadius: '8px' }} />
                  <Skeleton width="80px" height="28px" style={{ borderRadius: '8px' }} />
                  <Skeleton width="28px" height="28px" style={{ borderRadius: '8px' }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {filteredPets.length === 0 ? (
            <div className="petlink-empty-state">
              <div className="petlink-empty-icon-badge">
                {searchQuery.trim() ? <Search size={26} /> : <PawPrint size={26} />}
              </div>
              <h4>{searchQuery.trim() ? 'No companions match your search' : 'No companions added yet'}</h4>
              <p>
                {searchQuery.trim()
                  ? `No pets found for "${searchQuery}". Try a different name or clear the search.`
                  : 'Get started by clicking the "+" button above to register your first pet.'}
              </p>
              {searchQuery.trim() && (
                <button
                  type="button"
                  className="empty-reset-btn"
                  onClick={() => setSearchQuery('')}
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <div className="pets-grid">
              {filteredPets.map((pet) => (
                <div 
                  key={pet._id} 
                  className="pet-card" 
                  onClick={() => onViewDetails(pet._id)}
                  style={{ cursor: 'pointer' }}
                >
                  
                  {/* Photo Section */}
                  <div className="pet-card-image-wrapper">
                    <PetImage src={pet.image} imageSettings={pet.imageSettings} type="card" className="pet-card-image" />
                    
                    <span className={`pet-details-badge status-${(pet.activeStatus || 'ACTIVE').toLowerCase().replace(/_/g, '-')}`} style={{ position: 'absolute', bottom: '10px', right: '10px', fontSize: '9px', padding: '4px 10px', opacity: 0.95 }}>
                      {(pet.activeStatus || 'ACTIVE').replace(/_/g, ' ')}
                    </span>
                  </div>

                  {/* Body Content */}
                  <div className="pet-card-content">
                    <div className="pet-card-title-row">
                      <div>
                        <h4 className="pet-card-name">{pet.name}</h4>
                        <span className="pet-card-breed">{pet.breed} • {pet.species}</span>
                      </div>
                      <span className={`pet-card-gender-badge ${(pet.gender || 'Male').toLowerCase()}`}>
                        {pet.gender || 'Male'}
                      </span>
                    </div>

                    {/* Capsule Highlights */}
                    <div className="pet-card-capsules" style={{ marginBottom: '18px' }}>
                      <div className="pet-capsule">
                        <User size={11} color="var(--color-muted)" />
                        <span>{pet.age}</span>
                      </div>
                      <div className="pet-capsule">
                        <Activity size={11} color="var(--color-muted)" />
                        <span>{pet.weight}</span>
                      </div>
                      {pet.isVaccinated ? (
                        <div className="pet-capsule vaccinated">
                          <ShieldCheck size={11} color="#fff" />
                          <span>Vaccinated</span>
                        </div>
                      ) : null}
                    </div>

                    {/* Action buttons inside the card */}
                    <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--color-bg-light)', paddingTop: '12px', marginTop: 'auto' }}>
                      <button 
                        className="pet-btn-outline" 
                        style={{ flex: 1, padding: '6px 12px', fontSize: '11px', justifyContent: 'center' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditPet(pet._id);
                        }}
                      >
                        <Pencil size={12} />
                        Edit
                      </button>
                      <button 
                        className="pet-btn-outline danger" 
                        style={{ flex: 1, padding: '6px 12px', fontSize: '11px', justifyContent: 'center', opacity: (pet.activeStatus || '').toUpperCase() === 'IN_SHELTER' ? 0.5 : 1 }}
                        title={(pet.activeStatus || '').toUpperCase() === 'IN_SHELTER' ? 'Pet is currently in a shelter' : 'Delete pet profile'}
                        onClick={(e) => handleDeleteClick(e, pet)}
                      >
                        <Trash2 size={12} />
                        Delete
                      </button>
                    </div>

                  </div>

                </div>
              ))}
            </div>
          )}
        </>
      )}

      <AlertDialog open={deletePetId !== null} onOpenChange={(open) => { if (!open) setDeletePetId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Companion Profile</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete this companion profile? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="danger" onClick={proceedDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
