const express = require('express');
const router = express.Router();
const { verifyAuth } = require('../middleware/authMiddleware');
const {
  getAllPetsAdmin,
  updatePetStatusAdmin,
  deletePetAdmin,
  getAllSheltersAdmin,
  updateShelterStatusAdmin,
  getAllOrdersAdmin,
  updateOrderStatusAdmin,
  getPaymentsLedgerAdmin,
  broadcastNotificationAdmin,
  getReportsAdmin,
  getSystemStatusAdmin
} = require('../controllers/supabase/adminController');

router.get('/pets', verifyAuth, getAllPetsAdmin);
router.put('/pets/:petId/status', verifyAuth, updatePetStatusAdmin);
router.delete('/pets/:petId', verifyAuth, deletePetAdmin);

router.get('/shelters', verifyAuth, getAllSheltersAdmin);
router.put('/shelters/:id/status', verifyAuth, updateShelterStatusAdmin);

router.get('/orders', verifyAuth, getAllOrdersAdmin);
router.put('/orders/:id/status', verifyAuth, updateOrderStatusAdmin);

router.get('/payments', verifyAuth, getPaymentsLedgerAdmin);

router.post('/notifications/broadcast', verifyAuth, broadcastNotificationAdmin);

router.get('/reports', verifyAuth, getReportsAdmin);
router.get('/system-status', verifyAuth, getSystemStatusAdmin);

module.exports = router;
