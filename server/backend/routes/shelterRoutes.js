const express = require('express');
const router = express.Router();
const { verifyAuth } = require('../middleware/authMiddleware');
const { cacheResponse, invalidateOnMutation } = require('../utils/responseCache');
const {
  checkNameUniqueness,
  getShelterProfile,
  upsertShelterProfile,
  getShelterServices,
  createShelterService,
  updateShelterService,
  deleteShelterService,
  getShelterBookings,
  updateBookingStatus,
  getBookingCareLogs,
  addBookingCareLog,
  updateBookingTracking,
  cancelUserBooking,
  createShelterSafepayPayment,
  verifyShelterPayment,
  updateBookingPaymentStatus,
  getPublicShelters,
  getPublicShelterDetails,
  createBookingRequest,
  getUserBookings,
  getShelterReviews,
  createReview,
  respondToReview,
  getMessages,
  sendMessage,
  toggleWishlist,
  getWishlist
} = require('../controllers/supabase/shelterController');

// Profile checking and config
router.get('/check-name', checkNameUniqueness);
router.get('/profile', verifyAuth, getShelterProfile);
router.post('/profile', verifyAuth, invalidateOnMutation('shelters'), upsertShelterProfile);

// Services CRUD
router.get('/services', verifyAuth, getShelterServices);
router.post('/services', verifyAuth, invalidateOnMutation('shelters'), createShelterService);
router.put('/services/:id', verifyAuth, invalidateOnMutation('shelters'), updateShelterService);
router.delete('/services/:id', verifyAuth, invalidateOnMutation('shelters'), deleteShelterService);

// Bookings management (Provider)
router.get('/bookings', verifyAuth, getShelterBookings);
router.put('/bookings/:id/status', verifyAuth, invalidateOnMutation('shelters', 'marketplace'), updateBookingStatus);
router.put('/bookings/:id/payment-status', verifyAuth, updateBookingPaymentStatus);
router.get('/bookings/:id/care-logs', verifyAuth, getBookingCareLogs);
router.post('/bookings/:id/care-logs', verifyAuth, addBookingCareLog);
router.put('/bookings/:id/tracking', verifyAuth, updateBookingTracking);

// User specific bookings, cancellation & Safepay payment
router.get('/user/bookings', verifyAuth, getUserBookings);
router.put('/user/bookings/:id/cancel', verifyAuth, invalidateOnMutation('shelters', 'marketplace'), cancelUserBooking);
router.post('/user/bookings/:id/pay-safepay', verifyAuth, createShelterSafepayPayment);
router.get('/user/bookings/verify-payment/:tracker', verifyShelterPayment);

// Messages endpoints
router.get('/messages/:bookingId', getMessages);
router.post('/messages', verifyAuth, sendMessage);

// Reviews
router.get('/reviews', cacheResponse('shelters', 60), getShelterReviews);
router.post('/reviews', verifyAuth, invalidateOnMutation('shelters'), createReview);
router.post('/reviews/:id/response', verifyAuth, invalidateOnMutation('shelters'), respondToReview);

// Wishlists
router.post('/wishlist', verifyAuth, toggleWishlist);
router.get('/wishlist', verifyAuth, getWishlist);

// Public discovery (cached for 60s to dramatically reduce Supabase egress)
router.get('/public/list', cacheResponse('shelters', 60), getPublicShelters);
router.get('/public/:id', cacheResponse('shelters', 60), getPublicShelterDetails);
router.post('/public/bookings', verifyAuth, invalidateOnMutation('shelters', 'marketplace'), createBookingRequest);

module.exports = router;
