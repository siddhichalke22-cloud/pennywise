const express = require('express');
const {
  getDashboardSummary,
  searchUsers,
  updateProfile,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/dashboard', getDashboardSummary);
router.get('/search', searchUsers);
router.put('/profile', updateProfile);

module.exports = router;
