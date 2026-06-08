const express = require('express');
const router = express.Router();
const {
  updateProfile,
  updateVehicle,
  updatePreferences,
  getMyReviews
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');

router.put('/me', protect, updateProfile);
router.put('/me/vehicle', protect, updateVehicle);
router.put('/me/preferences', protect, updatePreferences);
router.get('/me/reviews', protect, getMyReviews);

module.exports = router;
