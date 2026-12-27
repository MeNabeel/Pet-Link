const express = require('express');
const router = express.Router();
const { invalidateOnMutation } = require('../utils/responseCache');
const { 
  getPetsByOwner, 
  getPetById, 
  addPet, 
  updatePet, 
  deletePet, 
  addVaccine, 
  addMedicalRecord 
} = require('../controllers/petController');

// Map CRUD pet routing endpoints
router.get('/owner/:ownerId', getPetsByOwner);
router.get('/:petId', getPetById);
router.post('/', invalidateOnMutation('marketplace'), addPet);
router.put('/:petId', invalidateOnMutation('marketplace'), updatePet);
router.delete('/:petId', invalidateOnMutation('marketplace'), deletePet);
router.post('/:petId/vaccine', addVaccine);
router.post('/:petId/medical-record', addMedicalRecord);

module.exports = router;
