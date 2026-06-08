const express = require('express');
const router = express.Router();
const {
  createBooking,
  getMyRides,
  getDriverRequests,
  acceptBooking,
  rejectBooking,
  cancelBooking,
  rateBooking
} = require('../controllers/bookingController');
const { protect } = require('../middleware/auth');

router.post('/', protect, createBooking);
router.get('/me', protect, getMyRides);
router.get('/driver', protect, getDriverRequests);
router.patch('/:id/accept', protect, acceptBooking);
router.patch('/:id/reject', protect, rejectBooking);
router.patch('/:id/cancel', protect, cancelBooking);
router.patch('/:id/rate', protect, rateBooking);

module.exports = router;
