const mongoose = require('mongoose');

const rideSchema = new mongoose.Schema(
  {
    driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    type: { type: String, enum: ['car', 'bike'], required: true },

    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },

    date: { type: String, required: true },        // YYYY-MM-DD
    depTime: { type: String, required: true },      // HH:mm
    arrTime: { type: String, default: '' },         // estimated, HH:mm

    price: { type: Number, default: 0, min: 0 }, // money feature removed; kept for compatibility
    totalSeats: { type: Number, required: true, min: 1, max: 6 },
    seatsAvailable: { type: Number, required: true, min: 0 },

    amenities: [{ type: String }],                  // ["AC","Music","Women Only"...]
    rules: mongoose.Schema.Types.Mixed,             // flexible object to support car/bike rules
    ruleType: { type: String, enum: ['car', 'bike'], default: 'car' },

    vehicleModel: { type: String, default: '' },
    badge: { type: String, enum: ['car', 'bike', 'premium'], default: 'car' },
    featured: { type: Boolean, default: false },

    status: {
      type: String,
      enum: ['active', 'completed', 'cancelled'],
      default: 'active'
    }
  },
  { timestamps: true }
);

// Helpful index for search queries
rideSchema.index({ from: 1, to: 1, date: 1, type: 1 });

module.exports = mongoose.model('Ride', rideSchema);
