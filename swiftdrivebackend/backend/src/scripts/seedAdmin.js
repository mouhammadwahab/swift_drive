/**
 * Seed Admin User for Testing
 * Run: node src/scripts/seedAdmin.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Admin = require('../models/Admin');

const seedAdmin = async () => {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGO_URI);
        console.log('✅ MongoDB connected');

        // Check if admin already exists
        const existingAdmin = await Admin.findOne({ email: 'admin@swiftdrive.com' });
        
        if (existingAdmin) {
            console.log('⚠️  Admin user already exists');
            console.log('Email:', existingAdmin.email);
            console.log('Role:', existingAdmin.role);
            process.exit(0);
        }

        // Create admin user
        const admin = await Admin.create({
            firstName: 'Super',
            lastName: 'Admin',
            email: 'admin@swiftdrive.com',
            password: 'Admin123!@#',
            phone: '1234567890',
            role: 'admin',
            adminLevel: 'super_admin',
            permissions: {
                manageUsers: true,
                manageOwners: true,
                manageVehicles: true,
                manageBookings: true,
                viewReports: true,
                manageDamageReports: true,
                managePayments: true,
                systemSettings: true,
                manageAdmins: true
            },
            isActive: true
        });

        console.log('✅ Admin user created successfully');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('📧 Email:', admin.email);
        console.log('🔑 Password: Admin123!@#');
        console.log('👤 Role:', admin.role);
        console.log('⭐ Admin Level:', admin.adminLevel);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('⚠️  IMPORTANT: Change the password after first login!');
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Error seeding admin:', error.message);
        process.exit(1);
    }
};

seedAdmin();
