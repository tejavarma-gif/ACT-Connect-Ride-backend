const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const vehicleSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['car', 'bike'], default: 'car' },
    model: { type: String, default: '' },        // e.g. "Honda City (2022)"
    number: { type: String, default: '' },       // e.g. "KA-01-MX-4729"
    color: { type: String, default: '' },        // e.g. "Pearl White"
    verified: { type: Boolean, default: false }
  },
  { _id: false }
);

const preferencesSchema = new mongoose.Schema(
  {
    music: { type: String, default: 'Bollywood / Pop' },
    paymentMethod: { type: String, default: 'UPI · ****7890' },
    notifications: { type: String, default: 'All enabled' },
    language: { type: String, default: 'English' },
    emergencyContact: { type: String, default: '' },
    shareTripLive: { type: Boolean, default: true },
    twoFactorAuth: { type: Boolean, default: true }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    handle: { type: String, default: '' },
    city: { type: String, default: 'Bangalore' },
    bio: { type: String, default: '' },
    avatarColor: { type: String, default: 'linear-gradient(135deg,#E4002B,#FF4D6D)' },
    initials: { type: String, default: '' },

    // Reputation / gamification
    rating: { type: Number, default: 5.0 },
    reviewsCount: { type: Number, default: 0 },
    ridesCount: { type: Number, default: 0 },
    memberSince: { type: Date, default: Date.now },
    level: { type: String, default: 'New Rider' },   // e.g. Gold Driver
    co2Saved: { type: Number, default: 0 },           // kg
    badges: [{ type: String }],

    // Money
    earningsTotal: { type: Number, default: 0 },
    earningsMonth: { type: Number, default: 0 },
    earningsToday: { type: Number, default: 0 },
    walletBalance: { type: Number, default: 0 },

    vehicle: { type: vehicleSchema, default: () => ({}) },
    preferences: { type: preferencesSchema, default: () => ({}) }
  },
  { timestamps: true }
);

// Hash password before save
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Auto-fill initials + handle if not provided
userSchema.pre('save', function (next) {
  if (!this.initials && this.name) {
    this.initials = this.name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
  if (!this.handle && this.name) {
    this.handle = '@' + this.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('User', userSchema);
