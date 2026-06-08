/**
 * Seeds ONLY clean login accounts — no fake rides, bookings or notifications.
 * Every ride/booking you see in the app afterwards is REAL data created by users.
 *
 * Each account starts with zero rides, zero earnings and no badges.
 * Run with:  npm run seed
 */
require('dotenv').config();
const connectDB = require('../config/db');
const mongoose = require('mongoose');
const User = require('../models/User');
const Ride = require('../models/Ride');
const Booking = require('../models/Booking');
const Notification = require('../models/Notification');

const run = async () => {
  await connectDB();
  console.log('🧹 Clearing existing data...');
  await Promise.all([
    User.deleteMany({}),
    Ride.deleteMany({}),
    Booking.deleteMany({}),
    Notification.deleteMany({})
  ]);

  console.log('👤 Creating clean demo accounts (no fake rides/earnings)...');

  // A few ready-to-use accounts so you can test multi-user flows immediately.
  // All passwords are: password123
  const accounts = [
    { name: 'Teja Varma', email: 'teja@actcorp.in', phone: '+91 90000 11111', color: 'linear-gradient(135deg,#E4002B,#FF4D6D)' },
    { name: 'Prabhas Raju', email: 'prabhas@actcorp.in', phone: '+91 90000 22222', color: 'linear-gradient(135deg,#00B5C7,#8B5CF6)' },
    { name: 'Arjun Reddy', email: 'arjun@actcorp.in', phone: '+91 90000 33333', color: 'linear-gradient(135deg,#8B5CF6,#F472B6)' }
  ];

  for (const a of accounts) {
    await User.create({
      name: a.name,
      email: a.email,
      phone: a.phone,
      password: 'password123',
      city: 'Bangalore',
      avatarColor: a.color,
      bio: '',
      // clean / real starting stats
      rating: 5.0,
      reviewsCount: 0,
      ridesCount: 0,
      level: 'New Rider',
      co2Saved: 0,
      badges: [],
      earningsTotal: 0,
      earningsMonth: 0,
      earningsToday: 0,
      walletBalance: 0,
      vehicle: { type: 'car', model: '', number: '', color: '', verified: false },
      preferences: {
        music: 'Any',
        paymentMethod: 'UPI',
        notifications: 'All enabled',
        language: 'English',
        emergencyContact: '',
        shareTripLive: true,
        twoFactorAuth: false
      }
    });
    console.log('   ✓ ' + a.email);
  }

  console.log('\n✅ Seed complete — clean accounts only, NO fake rides/bookings.');
  console.log('────────────────────────────────────────────────');
  console.log('  Login with any of these (password: password123):');
  console.log('    teja@actcorp.in');
  console.log('    prabhas@actcorp.in');
  console.log('    arjun@actcorp.in');
  console.log('');
  console.log('  Test the real flow:');
  console.log('   1. Log in as teja  → Offer a Ride (it is stored in DB)');
  console.log('   2. Log in as prabhas (use a DIFFERENT browser or incognito!)');
  console.log('   3. prabhas sees teja\'s ride in FIND RIDE (not in My Rides)');
  console.log('      teja sees his own ride in MY RIDES → As Driver (not Find Ride)');
  console.log('   4. prabhas requests it → teja accepts/rejects in My Rides');
  console.log('────────────────────────────────────────────────\n');

  await mongoose.connection.close();
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
