'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Navbar } from '@/components/Navbar';
import { IoCheckmarkCircle, IoCloseCircle } from 'react-icons/io5';
import toast from 'react-hot-toast';

export default function ProfilePage() {
  const router = useRouter();
  const { user, fetchUserProfile, updateProfile, updateDriverLicense, loading } = useAuthStore();

  const [activeTab, setActiveTab] = useState('personal');
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    street: '',
    city: '',
    state: '',
    country: '',
    zipCode: '',
    dateOfBirth: '',
  });

  const [licenseData, setLicenseData] = useState({
    number: '',
    expiryDate: '',
    issuingCountry: '',
  });

  useEffect(() => {
    fetchUserProfile();
  }, []);

  // Initialize form data from user
  useEffect(() => {
    if (user) {
      setFormData({
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        phone: user.phone || '',
        street: user.address?.street || '',
        city: user.address?.city || '',
        state: user.address?.state || '',
        country: user.address?.country || '',
        zipCode: user.address?.zipCode || '',
        dateOfBirth: user.dateOfBirth?.split('T')[0] || '',
      });

      if (user.driverLicense) {
        setLicenseData({
          number: user.driverLicense.number || '',
          expiryDate: user.driverLicense.expiryDate?.split('T')[0] || '',
          issuingCountry: user.driverLicense.issuingCountry || '',
        });
      }
    }
  }, [user]);

  const handlePersonalChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleLicenseChange = (e) => {
    const { name, value } = e.target;
    setLicenseData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleUpdatePersonal = async (e) => {
    e.preventDefault();

    if (!formData.firstName?.trim() || !formData.lastName?.trim()) {
      toast.error('First and last name are required');
      return;
    }
    if (!formData.phone?.trim()) {
      toast.error('Phone number is required');
      return;
    }
    if (!formData.city?.trim() || !formData.country?.trim()) {
      toast.error('City and country are required');
      return;
    }
    if (!formData.dateOfBirth?.trim()) {
      toast.error('Date of birth is required');
      return;
    }

    setSavingPersonal(true);
    try {
      const result = await updateProfile({
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: formData.phone.trim(),
        dateOfBirth: formData.dateOfBirth,
        address: {
          street: formData.street?.trim() || undefined,
          city: formData.city.trim(),
          state: formData.state?.trim() || undefined,
          country: formData.country.trim(),
          zipCode: formData.zipCode?.trim() || undefined,
        },
      });

      if (result.success) {
        toast.success('Profile updated successfully');
      } else {
        toast.error(result.error || 'Could not update profile');
      }
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleUpdateLicense = async (e) => {
    e.preventDefault();

    if (!licenseData.number || !licenseData.expiryDate) {
      toast.error('Please fill all required fields');
      return;
    }

    const result = await updateDriverLicense({
      number: licenseData.number,
      expiryDate: licenseData.expiryDate,
      issuingCountry: licenseData.issuingCountry,
    });

    if (result.success) {
      toast.success('Driver license updated successfully');
    } else {
      toast.error(result.error);
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50">
        <Navbar />

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Edit profile</h1>
            <p className="text-gray-600 mt-2">
              Manage your account information. You can also open this page anytime from the top nav:{' '}
              <strong>Edit profile</strong>, from the dashboard link, or Settings → Edit profile.
            </p>
          </div>

          {/* Main Content */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {/* Sidebar */}
            <div className="md:col-span-1">
              <div className="bg-white rounded-lg shadow-md p-4 sticky top-4">
                <button
                  onClick={() => setActiveTab('personal')}
                  className={`w-full text-left px-4 py-3 rounded-lg mb-2 transition ${
                    activeTab === 'personal'
                      ? 'bg-blue-100 text-blue-700 font-medium'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  Personal Info
                </button>
                <button
                  onClick={() => setActiveTab('license')}
                  className={`w-full text-left px-4 py-3 rounded-lg transition ${
                    activeTab === 'license'
                      ? 'bg-blue-100 text-blue-700 font-medium'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  Driver License
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="md:col-span-3">
              {/* Personal Information Tab */}
              {activeTab === 'personal' && (
                <div className="bg-white rounded-lg shadow-md p-6">
                  <h2 className="text-2xl font-bold text-gray-900 mb-2">
                    Personal Information
                  </h2>
                  <p className="text-sm text-gray-600 mb-6">
                    Update your name, contact details, and address. Email stays tied to your login and cannot be changed here.
                  </p>

                  <form onSubmit={handleUpdatePersonal} className="space-y-6">
                    {/* Name */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          First name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          name="firstName"
                          value={formData.firstName}
                          onChange={handlePersonalChange}
                          required
                          autoComplete="given-name"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Last name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          name="lastName"
                          value={formData.lastName}
                          onChange={handlePersonalChange}
                          required
                          autoComplete="family-name"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                    </div>

                    {/* Email (Read-only) */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Email (sign-in)
                      </label>
                      <input
                        type="email"
                        value={user?.email || ''}
                        disabled
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-gray-100 text-gray-600"
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        To change email, contact support or create a new account with a different address.
                      </p>
                    </div>

                    {/* Phone */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Phone number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        name="phone"
                        value={formData.phone}
                        onChange={handlePersonalChange}
                        required
                        autoComplete="tel"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Date of birth <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        name="dateOfBirth"
                        value={formData.dateOfBirth}
                        onChange={handlePersonalChange}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    {/* Address */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Street address
                      </label>
                      <input
                        type="text"
                        name="street"
                        value={formData.street}
                        onChange={handlePersonalChange}
                        autoComplete="street-address"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          City <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          name="city"
                          value={formData.city}
                          onChange={handlePersonalChange}
                          required
                          autoComplete="address-level2"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          State / region
                        </label>
                        <input
                          type="text"
                          name="state"
                          value={formData.state}
                          onChange={handlePersonalChange}
                          autoComplete="address-level1"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Country <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          name="country"
                          value={formData.country}
                          onChange={handlePersonalChange}
                          required
                          autoComplete="country-name"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Postal / ZIP code
                        </label>
                        <input
                          type="text"
                          name="zipCode"
                          value={formData.zipCode}
                          onChange={handlePersonalChange}
                          autoComplete="postal-code"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                    </div>

                    {/* Submit */}
                    <button
                      type="submit"
                      disabled={savingPersonal || loading}
                      className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:bg-gray-400 font-medium"
                    >
                      {savingPersonal ? 'Saving…' : 'Save profile'}
                    </button>
                  </form>
                </div>
              )}

              {/* Driver License Tab */}
              {activeTab === 'license' && (
                <div className="bg-white rounded-lg shadow-md p-6">
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">
                    Driver license (renters)
                  </h2>
                  <p className="text-sm text-gray-600 mb-6 leading-relaxed">
                    Add your own driver licence here after signing in as a <strong>customer / renter</strong> (
                    linked to your SwiftDrive app account).
                    Dealer showrooms use <strong>Showroom login</strong> for fleet and booking operations — showroom
                    accounts do not store renter licences on this profile.
                  </p>

                  {/* Verification Status */}
                  {user?.driverLicense && (
                    <div className="mb-6 p-4 rounded-lg bg-gray-50 border border-gray-200">
                      <div className="flex items-center space-x-2">
                        {user.driverLicense.verified ? (
                          <>
                            <IoCheckmarkCircle size={24} className="text-green-600" />
                            <div>
                              <p className="font-medium text-green-700">Verified</p>
                              <p className="text-sm text-gray-600">
                                Your driver license has been verified
                              </p>
                            </div>
                          </>
                        ) : (
                          <>
                            <IoCloseCircle size={24} className="text-yellow-600" />
                            <div>
                              <p className="font-medium text-yellow-700">Pending Verification</p>
                              <p className="text-sm text-gray-600">
                                Your license is awaiting admin verification
                              </p>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleUpdateLicense} className="space-y-6">
                    {/* License Number */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        License Number *
                      </label>
                      <input
                        type="text"
                        name="number"
                        value={licenseData.number}
                        onChange={handleLicenseChange}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="ABC123456"
                      />
                    </div>

                    {/* Expiry Date */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Expiry Date *
                      </label>
                      <input
                        type="date"
                        name="expiryDate"
                        value={licenseData.expiryDate}
                        onChange={handleLicenseChange}
                        required
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>

                    {/* Issuing Country */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Issuing Country
                      </label>
                      <input
                        type="text"
                        name="issuingCountry"
                        value={licenseData.issuingCountry}
                        onChange={handleLicenseChange}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="United States"
                      />
                    </div>

                    {/* Info */}
                    <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-sm text-blue-800">
                        <strong>Note:</strong> Your driver license information will be verified by our
                        admin team. This information is required to complete bookings.
                      </p>
                    </div>

                    {/* Submit */}
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:bg-gray-400 font-medium"
                    >
                      {loading ? 'Updating...' : 'Update License Information'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
