const express = require('express');
const {
  getDashboardSummary,
  getUserProfile,
  updateProfile,
  changePassword,
  getJoinedGroups,
  searchUsers,
  deleteAccount,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// All user profile and settings routes require JWT authentication
router.use(protect);

// Dashboard & Search
router.get('/dashboard', getDashboardSummary);
router.get('/search', searchUsers);

// Profile
router.get('/profile', getUserProfile);
router.put('/profile', updateProfile);

// Password & Security
router.put('/password', changePassword);

// Groups Joined
router.get('/groups', getJoinedGroups);

// Account Deletion
router.delete('/account', deleteAccount);

module.exports = router;
