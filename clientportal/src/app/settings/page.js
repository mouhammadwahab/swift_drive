'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import { Navbar } from '@/components/Navbar';
import { Spinner } from '@/components/Spinner';
import toast from 'react-hot-toast';

export default function SettingsPage() {
  const router = useRouter();
  const { user, logoutUser, loading: authLoading } = useAuthStore();
  const [activeTab, setActiveTab] = useState('account');
  const [loading, setLoading] = useState(false);
  const [notifications, setNotifications] = useState({
    email: true,
    sms: true,
    push: true,
    bookingUpdates: true,
    inspectionReminders: true,
    promotions: false,
  });
  const [privacy, setPrivacy] = useState({
    profileVisible: true,
    allowMessages: true,
    shareData: true,
  });

  const handleNotificationChange = (key) => {
    setNotifications((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handlePrivacyChange = (key) => {
    setPrivacy((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleLogout = async () => {
    logoutUser();
    router.push('/login');
  };

  const handleDeleteAccount = async () => {
    if (
      window.confirm(
        'Are you sure you want to delete your account? This action cannot be undone.'
      )
    ) {
      try {
        setLoading(true);
        logoutUser();
        router.push('/login');
        toast.success('Account deleted successfully');
      } catch (error) {
        toast.error('Failed to delete account');
      } finally {
        setLoading(false);
      }
    }
  };

  if (authLoading) return <Spinner />;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Settings</h1>
          <p className="text-gray-600">Manage your account preferences and settings</p>
        </div>

        {/* Settings Tabs */}
        <div className="bg-white rounded-lg shadow">
          <div className="border-b flex overflow-x-auto">
            {[
              { id: 'account', label: 'Edit profile' },
              { id: 'notifications', label: 'Notifications' },
              { id: 'privacy', label: 'Privacy' },
              { id: 'security', label: 'Security' },
            ].map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 font-medium transition border-b-2 whitespace-nowrap ${
                  activeTab === id
                    ? 'border-blue-600 text-blue-600 bg-blue-50'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-6">
            {activeTab === 'account' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Edit profile
                  </h3>
                  <p className="text-gray-600 text-sm mb-4">
                    Change your name, phone, date of birth, and address on the full profile page (opens below).
                  </p>
                  {user && (
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border rounded-lg p-4 bg-gray-50 mb-4">
                      <div>
                        <dt className="text-gray-500">Name</dt>
                        <dd className="font-medium text-gray-900">
                          {[user.firstName, user.lastName].filter(Boolean).join(' ') || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-gray-500">Email</dt>
                        <dd className="font-medium text-gray-900">{user.email || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-500">Phone</dt>
                        <dd className="font-medium text-gray-900">{user.phone || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-500">Location</dt>
                        <dd className="font-medium text-gray-900">
                          {[user.address?.city, user.address?.country].filter(Boolean).join(', ') || '—'}
                        </dd>
                      </div>
                    </dl>
                  )}
                  <Link
                    href="/profile"
                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition"
                  >
                    Open edit profile
                  </Link>
                </div>
              </div>
            )}

            {/* Notifications Tab */}
            {activeTab === 'notifications' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Notification Channels
                  </h3>
                  <div className="space-y-4">
                    {[
                      { key: 'email', label: 'Email Notifications' },
                      { key: 'sms', label: 'SMS Notifications' },
                      { key: 'push', label: 'Push Notifications' },
                    ].map(({ key, label }) => (
                      <label
                        key={key}
                        className="flex items-center gap-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={notifications[key]}
                          onChange={() => handleNotificationChange(key)}
                          className="w-5 h-5 text-blue-600 rounded"
                        />
                        <span className="text-gray-900 font-medium flex-1">{label}</span>
                        {notifications[key] && (
                          <span className="text-green-600 font-bold">✓</span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="border-t pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Notification Preferences
                  </h3>
                  <div className="space-y-4">
                    {[
                      { key: 'bookingUpdates', label: 'Booking Updates' },
                      { key: 'inspectionReminders', label: 'Inspection Reminders' },
                      { key: 'promotions', label: 'Promotions & Offers' },
                    ].map(({ key, label }) => (
                      <label
                        key={key}
                        className="flex items-center gap-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={notifications[key]}
                          onChange={() => handleNotificationChange(key)}
                          className="w-5 h-5 text-blue-600 rounded"
                        />
                        <span className="text-gray-900 font-medium flex-1">{label}</span>
                        {notifications[key] && (
                          <span className="text-green-600 font-bold">✓</span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Privacy Tab */}
            {activeTab === 'privacy' && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Privacy Settings
                </h3>
                {[
                  { key: 'profileVisible', label: 'Make profile visible to other users' },
                  { key: 'allowMessages', label: 'Allow other users to message me' },
                  { key: 'shareData', label: 'Share usage data to improve service' },
                ].map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center gap-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={privacy[key]}
                      onChange={() => handlePrivacyChange(key)}
                      className="w-5 h-5 text-blue-600 rounded"
                    />
                    <span className="text-gray-900 font-medium flex-1">{label}</span>
                    {privacy[key] && (
                      <span className="text-green-600 font-bold">✓</span>
                    )}
                  </label>
                ))}
              </div>
            )}

            {/* Security Tab */}
            {activeTab === 'security' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Account Security
                  </h3>
                  <div className="space-y-3">
                    <button className="w-full text-left p-4 border rounded-lg hover:bg-gray-50 transition">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">Change Password</p>
                          <p className="text-sm text-gray-500">Update your account password</p>
                        </div>
                        <span className="text-gray-400">→</span>
                      </div>
                    </button>
                    <button className="w-full text-left p-4 border rounded-lg hover:bg-gray-50 transition">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">Two-Factor Authentication</p>
                          <p className="text-sm text-gray-500">Add extra security to your account</p>
                        </div>
                        <span className="text-gray-400">→</span>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="border-t pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Sessions</h3>
                  <button className="w-full text-left p-4 border border-red-200 rounded-lg hover:bg-red-50 transition">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">Logout All Devices</p>
                        <p className="text-sm text-gray-500">Sign out from all devices</p>
                      </div>
                      <span className="text-gray-400">→</span>
                    </div>
                  </button>
                </div>

                <div className="border-t pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Danger Zone</h3>
                  <button
                    onClick={handleDeleteAccount}
                    className="w-full text-left p-4 border border-red-300 bg-red-50 rounded-lg hover:bg-red-100 transition"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-red-900">Delete Account</p>
                        <p className="text-sm text-red-700">Permanently delete your account</p>
                      </div>
                      <span className="text-red-500">→</span>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Logout Button */}
        <div className="mt-8">
          <button
            onClick={handleLogout}
            className="w-full px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 font-medium transition"
          >
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}
