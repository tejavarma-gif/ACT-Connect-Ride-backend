const Ride = require('../models/Ride');
const Booking = require('../models/Booking');
const User = require('../models/User');
const Notification = require('../models/Notification');

// Derive a sensible arrival time (~45 min after departure) if not given
const estimateArrival = (depTime) => {
  if (!depTime || !depTime.includes(':')) return '';
  const [h, m] = depTime.split(':').map(Number);
  const total = h * 60 + m + 45;
  const nh = Math.floor((total % (24 * 60)) / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
};

const buildAmenities = (rules, type) => {
  const a = [];
  
  if (type === 'bike') {
    // Bike-specific amenities
    if (rules.helmetProvided) a.push('Extra Helmet');
    if (rules.noSmoking) a.push('No Smoke');
    if (rules.womenOnly) a.push('Women Only');
    if (rules.cityCentric) a.push('City Only');
  } else {
    // Car-specific amenities
    if (rules.ac) a.push('AC');
    if (rules.music) a.push('Music');
    if (rules.noSmoking) a.push('No Smoke');
    if (rules.womenOnly) a.push('Women Only');
    if (rules.pets) a.push('Pets OK');
    if (rules.largeBags) a.push('Large Bags');
  }
  
  return a.length ? a : ['Comfort'];
};

// @route GET /api/rides  (optionalAuth) — search; hides the viewer's own rides
exports.getRides = async (req, res, next) => {
  try {
    const { from, to, type, date, sort } = req.query;
    const filter = { status: 'active', seatsAvailable: { $gt: 0 } };

    // Hide the viewer's OWN rides from Find Ride (they live in My Rides instead)
    if (req.user) {
      filter.driver = { $ne: req.user._id };
    }

    if (type && type !== 'all') filter.type = type;
    if (from) filter.from = { $regex: from.split(',')[0].trim(), $options: 'i' };
    if (to) filter.to = { $regex: to.split(',')[0].trim(), $options: 'i' };
    if (date) filter.date = date;

    let query = Ride.find(filter).populate(
      'driver',
      'name initials avatarColor rating reviewsCount'
    );

    if (sort === 'fast') query = query.sort({ depTime: 1 });
    else query = query.sort({ createdAt: -1 });

    let rides = await query.exec();

    // "Top Rated" sorts by the driver's rating (a populated field, so sort in JS)
    if (sort === 'rated') {
      rides = rides.sort(
        (a, b) => (b.driver?.rating || 0) - (a.driver?.rating || 0)
      );
    }

    res.json(rides);
  } catch (err) {
    next(err);
  }
};

// @route GET /api/rides/:id
exports.getRide = async (req, res, next) => {
  try {
    const ride = await Ride.findById(req.params.id).populate(
      'driver',
      'name initials avatarColor rating reviewsCount vehicle'
    );
    if (!ride) {
      res.status(404);
      throw new Error('Ride not found');
    }
    res.json(ride);
  } catch (err) {
    next(err);
  }
};

// @route POST /api/rides  (protected) — Offer a ride
exports.createRide = async (req, res, next) => {
  try {
    const { type, from, to, date, depTime, seats, rules = {} } = req.body;

    if (!from || !to) {
      res.status(400);
      throw new Error('From and To are required');
    }

    const totalSeats = type === 'bike' ? 1 : Number(seats) || 1;
    const amenities = buildAmenities(rules, type);
    const badge = type === 'bike' ? 'bike' : 'car';

    const ride = await Ride.create({
      driver: req.user._id,
      type: type || 'car',
      from,
      to,
      date: date || new Date().toISOString().split('T')[0],
      depTime: depTime || '08:00',
      arrTime: estimateArrival(depTime || '08:00'),
      price: 0,
      totalSeats,
      seatsAvailable: totalSeats,
      amenities,
      rules,
      ruleType: type || 'car',
      vehicleModel: req.user.vehicle?.model || '',
      badge,
      featured: false
    });

    await Notification.create({
      user: req.user._id,
      icon: type === 'bike' ? '🏍️' : '🚗',
      text: `Your ride <strong>${from} → ${to}</strong> is now live.`
    });

    const populated = await ride.populate(
      'driver',
      'name initials avatarColor rating reviewsCount'
    );
    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
};

// @route GET /api/rides/me/offered  (protected)
exports.getMyOfferedRides = async (req, res, next) => {
  try {
    const rides = await Ride.find({ driver: req.user._id }).sort({ createdAt: -1 });
    res.json(rides);
  } catch (err) {
    next(err);
  }
};

// @route DELETE /api/rides/:id  (protected) — PERMANENTLY delete an offered ride
exports.cancelRide = async (req, res, next) => {
  try {
    const ride = await Ride.findById(req.params.id);
    if (!ride) {
      res.status(404);
      throw new Error('Ride not found');
    }
    if (ride.driver.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('You can only cancel rides you offered');
    }

    // Notify passengers who had an active request on this ride
    const bookings = await Booking.find({
      ride: ride._id,
      status: { $in: ['pending', 'accepted', 'active'] }
    });
    for (const b of bookings) {
      await Notification.create({
        user: b.passenger,
        icon: '🚫',
        text: `The ride <strong>${ride.from} → ${ride.to}</strong> was cancelled by the driver.`
      });
    }

    // Permanently remove the ride and all its bookings/requests
    await Booking.deleteMany({ ride: ride._id });
    await Ride.deleteOne({ _id: ride._id });

    res.json({ message: 'Ride deleted permanently', id: ride._id });
  } catch (err) {
    next(err);
  }
};

// @route PATCH /api/rides/:id/complete  (protected, driver) — mark ride completed
exports.completeRide = async (req, res, next) => {
  try {
    const ride = await Ride.findById(req.params.id);
    if (!ride) {
      res.status(404);
      throw new Error('Ride not found');
    }
    if (ride.driver.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('You can only complete rides you offered');
    }
    if (ride.status !== 'active') {
      res.status(400);
      throw new Error(`Ride is already ${ride.status}`);
    }

    ride.status = 'completed';
    await ride.save();

    // Complete accepted/active bookings → passengers can now rate
    const accepted = await Booking.find({
      ride: ride._id,
      status: { $in: ['accepted', 'active'] }
    });
    for (const b of accepted) {
      b.status = 'completed';
      await b.save();
      await Notification.create({
        user: b.passenger,
        icon: '🏁',
        text: `Your ride <strong>${ride.from} → ${ride.to}</strong> is complete. Please rate your experience!`
      });
    }

    // Cancel any still-pending requests on a completed ride
    const pending = await Booking.find({ ride: ride._id, status: 'pending' });
    for (const b of pending) {
      b.status = 'cancelled';
      await b.save();
      await Notification.create({
        user: b.passenger,
        icon: '🚫',
        text: `The ride <strong>${ride.from} → ${ride.to}</strong> was completed before your request was accepted.`
      });
    }

    // Count one completed ride for the driver
    const driver = await User.findById(req.user._id);
    if (driver) {
      driver.ridesCount += 1;
      if (driver.ridesCount >= 50 && driver.level !== 'Gold Driver') {
        driver.level = 'Gold Driver';
        if (!driver.badges.includes('Gold Driver')) driver.badges.push('Gold Driver');
      }
      await driver.save();
    }

    res.json({ message: 'Ride marked as completed', id: ride._id });
  } catch (err) {
    next(err);
  }
};

// @route PATCH /api/rides/:id/complete  (protected, driver) — mark ride completed
// Marks the ride completed, completes all accepted/active bookings (so passengers
// can rate), expires any still-pending requests, and notifies everyone.
exports.completeRide = async (req, res, next) => {
  try {
    const ride = await Ride.findById(req.params.id);
    if (!ride) {
      res.status(404);
      throw new Error('Ride not found');
    }
    if (ride.driver.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('You can only complete rides you offered');
    }
    if (ride.status === 'completed') {
      res.status(400);
      throw new Error('Ride is already completed');
    }

    // Can only complete a ride that actually has a confirmed passenger
    const acceptedCount = await Booking.countDocuments({
      ride: ride._id,
      status: { $in: ['accepted', 'active'] }
    });
    if (acceptedCount === 0) {
      res.status(400);
      throw new Error('Accept at least one request before completing the ride');
    }

    ride.status = 'completed';
    await ride.save();

    // Count this as one completed ride for the driver (+ a little CO2 saved)
    req.user.ridesCount = (req.user.ridesCount || 0) + 1;
    req.user.co2Saved = (req.user.co2Saved || 0) + 2;
    if (req.user.ridesCount >= 50 && req.user.level !== 'Gold Driver') {
      req.user.level = 'Gold Driver';
      if (!req.user.badges.includes('Gold Driver')) req.user.badges.push('Gold Driver');
    }
    await req.user.save();

    // Riders who actually travelled → completed, prompt them to rate
    const accepted = await Booking.find({
      ride: ride._id,
      status: { $in: ['accepted', 'active'] }
    });
    for (const b of accepted) {
      b.status = 'completed';
      await b.save();
      await Notification.create({
        user: b.passenger,
        icon: '🏁',
        text: `Your ride <strong>${ride.from} → ${ride.to}</strong> is completed. Please rate your driver!`
      });
    }

    // Any still-pending requests expire
    const pending = await Booking.find({ ride: ride._id, status: 'pending' });
    for (const b of pending) {
      b.status = 'rejected';
      await b.save();
      await Notification.create({
        user: b.passenger,
        icon: '⌛',
        text: `Your request for <strong>${ride.from} → ${ride.to}</strong> expired — the ride was completed.`
      });
    }

    res.json({ message: 'Ride marked as completed', id: ride._id });
  } catch (err) {
    next(err);
  }
};

// @route GET /api/rides/stats/today  — dashboard stat cards
exports.getStats = async (req, res, next) => {
  try {
    const cars = await Ride.countDocuments({ status: 'active', type: 'car' });
    const bikes = await Ride.countDocuments({ status: 'active', type: 'bike' });
    const seatsAgg = await Ride.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: null, seats: { $sum: '$seatsAvailable' } } }
    ]);
    const seatsOpen = seatsAgg.length ? seatsAgg[0].seats : 0;
    res.json({
      carsAvailable: cars,
      bikesAvailable: bikes,
      seatsOpen,
      totalAvailable: cars + bikes
    });
  } catch (err) {
    next(err);
  }
};
