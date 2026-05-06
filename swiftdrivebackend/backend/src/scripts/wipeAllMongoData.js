/**
 * Deletes ALL documents from application collections (users, vehicles, bookings, etc.).
 *
 * SAFETY: Set both env vars before running:
 *   CONFIRM_WIPE_ALL=YES_I_AM_SURE
 *   MONGO_URI=... (from .env or inline)
 *
 * From backend directory:
 *   CONFIRM_WIPE_ALL=YES_I_AM_SURE node src/scripts/wipeAllMongoData.js
 *
 * Windows PowerShell:
 *   $env:CONFIRM_WIPE_ALL="YES_I_AM_SURE"; node src/scripts/wipeAllMongoData.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const mongoose = require('mongoose');
const models = require('../models');

const ORDER = [
  'Message',
  'Conversation',
  'Notification',
  'Payment',
  'DamageReport',
  'ProviderReview',
  'Review',
  'Booking',
  'Vehicle',
  'User',
  'ServiceProvider',
  'Owner',
  'Admin',
];

async function wipe() {
  if (process.env.CONFIRM_WIPE_ALL !== 'YES_I_AM_SURE') {
    // eslint-disable-next-line no-console
    console.error(
      'Refusing to run: set CONFIRM_WIPE_ALL=YES_I_AM_SURE (prevents accidental wipe).'
    );
    process.exit(1);
  }
  const uri = process.env.MONGO_URI;
  if (!uri) {
    // eslint-disable-next-line no-console
    console.error('MONGO_URI is not set.');
    process.exit(1);
  }

  await mongoose.connect(uri);
  const results = {};

  for (const name of ORDER) {
    const Model = mongoose.models[name] || models[name];
    if (!Model) {
      // eslint-disable-next-line no-console
      console.warn(`Skip unknown model: ${name}`);
      continue;
    }
    const r = await Model.deleteMany({});
    results[name] = r.deletedCount;
    // eslint-disable-next-line no-console
    console.log(`${name}: deleted ${r.deletedCount}`);
  }

  // Any other registered models not in ORDER (e.g. added later)
  for (const name of Object.keys(mongoose.models)) {
    if (ORDER.includes(name)) continue;
    const Model = mongoose.models[name];
    const r = await Model.deleteMany({});
    if (r.deletedCount > 0) {
      results[name] = r.deletedCount;
      // eslint-disable-next-line no-console
      console.log(`${name} (extra): deleted ${r.deletedCount}`);
    }
  }

  await mongoose.disconnect();
  // eslint-disable-next-line no-console
  console.log('Done.', JSON.stringify(results, null, 2));
}

wipe().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
