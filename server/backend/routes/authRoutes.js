const express = require('express');
const router = express.Router();
const { 
  sendSignupOtp, registerUser, loginUser, forgotPassword, resetPassword, changePassword,
  updateUserProfile, getUserProfile, getAllUsers, updateUserStatus, deleteUser, deleteMyAccount,
  getSystemAnalytics, updateUserRole
} = require('../controllers/authController');

// Map routing endpoints
if (sendSignupOtp) {
  router.post('/send-signup-otp', sendSignupOtp);
}
router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
if (changePassword) {
  router.put('/change-password', changePassword);
}
if (deleteMyAccount) {
  router.delete('/delete-account', deleteMyAccount);
}
router.put('/profile', updateUserProfile);
router.get('/profile/:userId', getUserProfile);

// Admin User Management routes
router.get('/users', getAllUsers);
router.put('/users/:userId/status', updateUserStatus);
router.put('/users/:userId/role', updateUserRole);
router.delete('/users/:userId', deleteUser);

// Admin Analytics routes
router.get('/analytics', getSystemAnalytics);

module.exports = router;
