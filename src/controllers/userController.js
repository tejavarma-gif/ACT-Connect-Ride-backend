const User = require('../models/User');
const Notification = require('../models/Notification');

const publicUser = (u) => {
  const obj = u.toObject ? u.toObject() : u;
  delete obj.password;
  return obj;
};

// @route PUT /api/users/me  (protected) — edit profile
exports.updateProfile = async (req, res, next) => {
  try {
    const allowed = ['name', 'city', 'bio', 'phone'];
    allowed.forEach((f) => {
      if (req.body[f] !== undefined) req.user[f] = req.body[f];
    });
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  } catch (err) {
    next(err);
  }
};

// @route PUT /api/users/me/vehicle  (protected)
exports.updateVehicle = async (req, res, next) => {
  try {
    const { type, model, number, color } = req.body;
    req.user.vehicle = {
      type: type || req.user.vehicle.type,
      model: model ?? req.user.vehicle.model,
      number: number ?? req.user.vehicle.number,
      color: color ?? req.user.vehicle.color,
      verified: req.user.vehicle.verified
    };
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  } catch (err) {
    next(err);
  }
};

// @route PUT /api/users/me/preferences  (protected)
exports.updatePreferences = async (req, res, next) => {
  try {
    req.user.preferences = { ...req.user.preferences.toObject(), ...req.body };
    await req.user.save();
    res.json({ user: publicUser(req.user) });
  } catch (err) {
    next(err);
  }
};

// @route GET /api/users/me/reviews  (protected) — reviews written about me as a driver
exports.getMyReviews = async (req, res, next) => {
  try {
    const Booking = require('../models/Booking');
    const reviews = await Booking.find({
      driver: req.user._id,
      rated: true
    })
      .populate('passenger', 'name initials avatarColor')
      .populate('ride', 'from to')
      .sort({ updatedAt: -1 })
      .limit(20);

    const list = reviews.map((b) => ({
      _id: b._id,
      passengerName: b.passenger ? b.passenger.name : 'Passenger',
      passengerInitials: b.passenger ? b.passenger.initials : '?',
      passengerColor: b.passenger ? b.passenger.avatarColor : '',
      rating: b.ratingValue || 5,
      text: b.reviewText || '',
      route: b.ride ? `${b.ride.from} → ${b.ride.to}` : '',
      date: b.updatedAt
    }));
    res.json(list);
  } catch (err) {
    next(err);
  }
};

// ── Notifications ──────────────────────────────────────────
// @route GET /api/notifications  (protected)
exports.getNotifications = async (req, res, next) => {
  try {
    const list = await Notification.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30);
    const unread = list.filter((n) => !n.read).length;
    res.json({ notifications: list, unread });
  } catch (err) {
    next(err);
  }
};

// @route PATCH /api/notifications/read-all  (protected)
exports.markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { user: req.user._id, read: false },
      { read: true }
    );
    res.json({ message: 'All marked as read' });
  } catch (err) {
    next(err);
  }
};
