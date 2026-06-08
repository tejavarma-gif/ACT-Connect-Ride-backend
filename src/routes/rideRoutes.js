const express = require('express');
const router = express.Router();
const {
  getRides,
  getRide,
  createRide,
  getMyOfferedRides,
  cancelRide,
  completeRide,
  getStats
} = require('../controllers/rideController');
const { protect, optionalAuth } = require('../middleware/auth');

router.get('/', optionalAuth, getRides);
router.get('/stats/today', getStats);
router.get('/me/offered', protect, getMyOfferedRides);
router.post('/', protect, createRide);
router.patch('/:id/complete', protect, completeRide);
router.get('/:id', getRide);
router.delete('/:id', protect, cancelRide);

module.exports = router;
