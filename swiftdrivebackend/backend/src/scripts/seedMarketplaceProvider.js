const path = require('path');
// Match server.js resolution order:
// 1) swiftdrivebackend/.env (repo-level)
// 2) swiftdrivebackend/backend/.env (backend-local overrides)
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '..', '.env') });
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env') });

const mongoose = require('mongoose');
const { ServiceProvider, Vehicle } = require('../models');

const MARKETPLACE_EMAIL =
    process.env.MARKETPLACE_SP_EMAIL || 'marketplace@swiftdrive.com';
const MARKETPLACE_PASSWORD =
    process.env.MARKETPLACE_SP_PASSWORD || 'marketplace_dev_password';

async function ensureMarketplaceProvider() {
    let provider = await ServiceProvider.findOne({ email: MARKETPLACE_EMAIL });
    if (provider) return provider;

    const now = Date.now().toString().slice(-6);
    provider = await ServiceProvider.create({
        companyName: 'SwiftDrive Marketplace',
        businessType: 'rental_agency',
        ownerName: { firstName: 'Marketplace', lastName: 'Team' },
        email: MARKETPLACE_EMAIL,
        password: MARKETPLACE_PASSWORD,
        phone: { primary: '03001234567' },
        businessAddress: {
            street: 'Main Boulevard 1',
            city: 'Lahore',
            state: 'Punjab',
            country: 'Pakistan',
            zipCode: '54000'
        },
        registration: {
            businessLicenseNumber: `MKP-${now}`,
            taxId: `MKP-TAX-${now}`
        },
        verification: { status: 'verified', verifiedAt: new Date() },
        agreement: { status: 'signed', signedAt: new Date(), version: 'v1' },
        status: { isActive: true, isSuspended: false }
    });

    return provider;
}

function vehicleSeed(ownerId) {
    return [
        {
            owner: ownerId,
            make: 'Toyota',
            model: 'Corolla',
            year: 2022,
            category: 'sedan',
            color: 'White',
            registrationNumber: 'MKP-1001',
            specifications: {
                transmission: 'automatic',
                fuelType: 'petrol',
                seatingCapacity: 5,
                mileage: 15,
                engineCapacity: '1.8L',
                doors: 4
            },
            features: ['ac', 'gps', 'bluetooth', 'backup_camera'],
            images: [{ url: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d', isPrimary: true }],
            pricing: { perDay: 6500, perWeek: 42000, perMonth: 155000, currency: 'PKR', securityDeposit: 25000 },
            location: { address: 'Gulberg Main Blvd', city: 'Lahore', country: 'Pakistan' },
            condition: { overall: 'good', currentMileage: 32000 },
            insurance: { expiryDate: new Date('2027-12-31') },
            rating: { average: 4.6, totalReviews: 87 },
            isActive: true,
            approvalStatus: 'approved'
        },
        {
            owner: ownerId,
            make: 'Honda',
            model: 'Civic',
            year: 2021,
            category: 'sedan',
            color: 'Black',
            registrationNumber: 'MKP-1002',
            specifications: {
                transmission: 'automatic',
                fuelType: 'petrol',
                seatingCapacity: 5,
                mileage: 14,
                engineCapacity: '1.5L',
                doors: 4
            },
            features: ['ac', 'gps', 'bluetooth', 'parking_sensors'],
            images: [{ url: 'https://images.unsplash.com/photo-1549924231-f129b911e442', isPrimary: true }],
            pricing: { perDay: 7200, perWeek: 47000, perMonth: 172000, currency: 'PKR', securityDeposit: 28000 },
            location: { address: 'DHA Phase 6', city: 'Lahore', country: 'Pakistan' },
            condition: { overall: 'excellent', currentMileage: 26000 },
            insurance: { expiryDate: new Date('2027-12-31') },
            rating: { average: 4.7, totalReviews: 95 },
            isActive: true,
            approvalStatus: 'approved'
        },
        {
            owner: ownerId,
            make: 'Kia',
            model: 'Sportage',
            year: 2023,
            category: 'suv',
            color: 'Silver',
            registrationNumber: 'MKP-1003',
            specifications: {
                transmission: 'automatic',
                fuelType: 'petrol',
                seatingCapacity: 5,
                mileage: 12,
                engineCapacity: '2.0L',
                doors: 4
            },
            features: ['ac', 'gps', 'bluetooth', 'cruise_control'],
            images: [{ url: 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c', isPrimary: true }],
            pricing: { perDay: 9800, perWeek: 63500, perMonth: 228000, currency: 'PKR', securityDeposit: 40000 },
            location: { address: 'MM Alam Road', city: 'Lahore', country: 'Pakistan' },
            condition: { overall: 'excellent', currentMileage: 15000 },
            insurance: { expiryDate: new Date('2027-12-31') },
            rating: { average: 4.8, totalReviews: 112 },
            isActive: true,
            approvalStatus: 'approved'
        }
    ];
}

async function upsertVehicles(providerId) {
    const seeds = vehicleSeed(providerId);
    const ids = [];

    for (const seed of seeds) {
        const doc = await Vehicle.findOneAndUpdate(
            { registrationNumber: seed.registrationNumber },
            { $set: seed },
            { upsert: true, new: true, runValidators: true }
        );
        ids.push(doc._id);
    }

    await ServiceProvider.findByIdAndUpdate(providerId, {
        $set: {
            'fleet.totalVehicles': ids.length,
            'fleet.activeVehicles': ids.length,
            'verification.status': 'verified',
            'agreement.status': 'signed',
            'status.isActive': true,
            'status.isSuspended': false
        },
        $addToSet: { 'fleet.vehicles': { $each: ids } }
    });

    return ids.length;
}

async function main() {
    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is missing. Set it in swiftdrivebackend/.env or backend/.env');
    }

    await mongoose.connect(process.env.MONGO_URI);
    const provider = await ensureMarketplaceProvider();
    const count = await upsertVehicles(provider._id);
    console.log(`Seed complete. Marketplace provider: ${provider.email}`);
    console.log(`Vehicles available for marketplace: ${count}`);
    await mongoose.disconnect();
}

main().catch(async (err) => {
    console.error('Seed failed:', err.message);
    try { await mongoose.disconnect(); } catch (_) {}
    process.exit(1);
});
