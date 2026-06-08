const Booking = require('../models/Booking');
const Ride = require('../models/Ride');
const User = require('../models/User');
const Notification = require('../models/Notification');

// phone is only shared once the request is confirmed
const SHARED = ['accepted', 'active', 'completed'];

// @route POST /api/bookings  (protected) — REQUEST a ride (seat held as pending)
exports.createBooking = async (req, res, next) => {
  try {
    const { rideId, seats = 1 } = req.body;
    const ride = await Ride.findById(rideId).populate('driver', 'name');
    if (!ride) {
      res.status(404);
      throw new Error('Ride not found');
    }
    if (ride.status !== 'active') {
      res.status(400);
      throw new Error('This ride is no longer available');
    }
    if (ride.driver._id.toString() === req.user._id.toString()) {
      res.status(400);
      throw new Error('You cannot book your own ride');
    }
    if (ride.seatsAvailable < seats) {
      res.status(400);
      throw new Error('Not enough seats available');
    }

    const existing = await Booking.findOne({
      ride: ride._id,
      passenger: req.user._id,
      status: { $in: ['pending', 'accepted', 'active'] }
    });
    if (existing) {
      res.status(400);
      throw new Error('You already have a request on this ride');
    }

    const booking = await Booking.create({
      ride: ride._id,
      passenger: req.user._id,
      driver: ride.driver._id,
      seats,
      status: 'pending'
    });

    ride.seatsAvailable = Math.max(0, ride.seatsAvailable - seats);
    await ride.save();

    await Notification.create({
      user: req.user._id,
      icon: '⏳',
      text: `Request sent for <strong>${ride.from} → ${ride.to}</strong>. Waiting for ${ride.driver.name} to accept.`
    });
    await Notification.create({
      user: ride.driver._id,
      icon: '🙋',
      text: `<strong>${req.user.name}</strong> requested ${seats} seat(s) on your ${ride.from} → ${ride.to} ride. Accept or reject it in My Rides.`
    });

    res.status(201).json(booking);
  } catch (err) {
    next(err);
  }
};

// @route GET /api/bookings/me  (protected) — rides I requested as a PASSENGER
exports.getMyRides = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ passenger: req.user._id })
      .populate('ride', 'from to date depTime type arrTime')
      .populate('driver', 'name initials avatarColor phone')
      .sort({ createdAt: -1 });

    const list = bookings
      .filter((b) => b.ride)
      .map((b) => ({
        _id: b._id,
        type: b.ride.type,
        from: b.ride.from,
        to: b.ride.to,
        date: b.ride.date,
        time: b.ride.depTime,
        status: b.status,
        driver: b.driver ? b.driver.name : 'Driver',
        // share driver's phone only once accepted
        driverPhone: b.driver && SHARED.includes(b.status) ? b.driver.phone : '',
        seats: b.seats,
        rated: b.rated
      }));
    res.json(list);
  } catch (err) {
    next(err);
  }
};

// @route GET /api/bookings/driver  (protected) — my offered rides WITH their requests
exports.getDriverRequests = async (req, res, next) => {
  try {
    const rides = await Ride.find({ driver: req.user._id }).sort({ createdAt: -1 });

    const result = [];
    for (const ride of rides) {
      const bookings = await Booking.find({ ride: ride._id })
        .populate('passenger', 'name initials avatarColor rating reviewsCount phone')
        .sort({ createdAt: -1 });

      result.push({
        _id: ride._id,
        type: ride.type,
        from: ride.from,
        to: ride.to,
        date: ride.date,
        time: ride.depTime,
        status: ride.status,
        seatsAvailable: ride.seatsAvailable,
        totalSeats: ride.totalSeats,
        requests: bookings.map((b) => ({
          _id: b._id,
          passengerName: b.passenger ? b.passenger.name : 'Passenger',
          passengerInitials: b.passenger ? b.passenger.initials : '?',
          passengerColor: b.passenger ? b.passenger.avatarColor : '',
          passengerRating: b.passenger ? b.passenger.rating : 5,
          // share passenger's phone only once accepted
          passengerPhone:
            b.passenger && SHARED.includes(b.status) ? b.passenger.phone : '',
          seats: b.seats,
          status: b.status
        }))
      });
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// @route PATCH /api/bookings/:id/accept  (protected, driver)
exports.acceptBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('ride', 'from to')
      .populate('passenger', 'name');
    if (!booking) {
      res.status(404);
      throw new Error('Request not found');
    }
    if (booking.driver.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('Only the ride owner can accept this request');
    }
    if (booking.status !== 'pending') {
      res.status(400);
      throw new Error(`Request is already ${booking.status}`);
    }
    booking.status = 'accepted';
    await booking.save();

    await Notification.create({
      user: booking.passenger._id,
      icon: '✅',
      text: `Your request for <strong>${booking.ride.from} → ${booking.ride.to}</strong> was accepted by ${req.user.name}! You can now see each other's contact number.`
    });
    res.json({ message: 'Request accepted', booking });
  } catch (err) {
    next(err);
  }
};

// @route PATCH /api/bookings/:id/reject  (protected, driver)
exports.rejectBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('ride')
      .populate('passenger', 'name');
    if (!booking) {
      res.status(404);
      throw new Error('Request not found');
    }
    if (booking.driver.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('Only the ride owner can reject this request');
    }
    if (booking.status !== 'pending') {
      res.status(400);
      throw new Error(`Request is already ${booking.status}`);
    }
    booking.status = 'rejected';
    await booking.save();

    if (booking.ride && booking.ride.status === 'active') {
      booking.ride.seatsAvailable = Math.min(
        booking.ride.totalSeats,
        booking.ride.seatsAvailable + booking.seats
      );
      await booking.ride.save();
    }

    await Notification.create({
      user: booking.passenger._id,
      icon: '❌',
      text: `Your request for <strong>${booking.ride.from} → ${booking.ride.to}</strong> was declined. Your seat hold has been released.`
    });
    res.json({ message: 'Request rejected', booking });
  } catch (err) {
    next(err);
  }
};

// @route PATCH /api/bookings/:id/cancel  (protected) — passenger cancels
exports.cancelBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('ride');
    if (!booking) {
      res.status(404);
      throw new Error('Booking not found');
    }
    if (booking.passenger.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('You can only cancel your own booking');
    }
    if (['completed', 'rejected', 'cancelled'].includes(booking.status)) {
      res.status(400);
      throw new Error('This booking can no longer be cancelled');
    }
    const wasHolding = ['pending', 'accepted', 'active'].includes(booking.status);
    booking.status = 'cancelled';
    await booking.save();

    if (wasHolding && booking.ride && booking.ride.status === 'active') {
      booking.ride.seatsAvailable = Math.min(
        booking.ride.totalSeats,
        booking.ride.seatsAvailable + booking.seats
      );
      await booking.ride.save();
    }

    await Notification.create({
      user: req.user._id,
      icon: '↩️',
      text: `Your ride to <strong>${booking.ride ? booking.ride.to : ''}</strong> was cancelled.`
    });
    res.json({ message: 'Booking cancelled', booking });
  } catch (err) {
    next(err);
  }
};

// @route PATCH /api/bookings/:id/rate  (protected) — rate + review a completed ride
exports.rateBooking = async (req, res, next) => {
  try {
    const { value, review } = req.body;
    const rating = Math.min(5, Math.max(1, Number(value) || 5));
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      res.status(404);
      throw new Error('Booking not found');
    }
    if (booking.passenger.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('You can only rate your own ride');
    }
    if (booking.status !== 'completed') {
      res.status(400);
      throw new Error('You can only rate a completed ride');
    }
    if (booking.rated) {
      res.status(400);
      throw new Error('You already rated this ride');
    }
    booking.rated = true;
    booking.ratingValue = rating;
    booking.reviewText = (review || '').toString().slice(0, 500);
    await booking.save();

    const driver = await User.findById(booking.driver);
    if (driver) {
      const newCount = driver.reviewsCount + 1;
      driver.rating = Number(
        ((driver.rating * driver.reviewsCount + rating) / newCount).toFixed(2)
      );
      driver.reviewsCount = newCount;
      if (driver.ridesCount >= 50 && driver.level !== 'Gold Driver') {
        driver.level = 'Gold Driver';
        if (!driver.badges.includes('Gold Driver')) driver.badges.push('Gold Driver');
      }
      await driver.save();
      await Notification.create({
        user: driver._id,
        icon: '⭐',
        text: `${req.user.name} rated you <strong>${rating} stars</strong>${
          booking.reviewText ? ': “' + booking.reviewText + '”' : '.'
        }`
      });
    }
    res.json({ message: 'Thanks for your review!', booking });
  } catch (err) {
    next(err);
  }
};
