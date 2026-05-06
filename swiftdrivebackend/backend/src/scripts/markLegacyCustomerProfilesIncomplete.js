/**
 * One-time / maintenance: set isProfileComplete=false for customers who still
 * fail current renter rules (synthetic phone, Unknown address, missing license, etc.).
 *
 * Usage (from backend folder): node src/scripts/markLegacyCustomerProfilesIncomplete.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const mongoose = require('mongoose');
const User = require('../models/User');

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI is not set');
  }
  await mongoose.connect(uri);
  const cursor = User.find({}).cursor();
  let updated = 0;
  for await (const doc of cursor) {
    const missing = User.customerProfileMissingFields(doc);
    if (missing.length > 0 && doc.isProfileComplete) {
      await User.updateOne({ _id: doc._id }, { $set: { isProfileComplete: false } });
      updated += 1;
    }
  }
  // eslint-disable-next-line no-console
  console.log(
    `Marked ${updated} customer(s) as profile incomplete (legacy / placeholder data).`
  );
  await mongoose.disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
