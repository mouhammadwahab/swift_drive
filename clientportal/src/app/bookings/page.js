'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useBookingStore } from '@/store/bookingStore';
import { Navbar } from '@/components/Navbar';
import { Spinner } from '@/components/Spinner';
import { Alert } from '@/components/Alert';
import {
  IoCalendarOutline,
  IoLocationOutline,
  IoPricetagsOutline,
  IoCheckmarkCircle,
  IoCloseCircle,
  IoTimeOutline,
  IoCarSportOutline,
  IoChatbubbleOutline,
} from 'react-icons/io5';
import toast from 'react-hot-toast';


const statusColors = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  confirmed: 'bg-blue-100 text-blue-800 border-blue-300',
  active: 'bg-green-100 text-green-800 border-green-300',
  completed: 'bg-gray-100 text-gray-800 border-gray-300',
  cancelled: 'bg-red-100 text-red-800 border-red-300',
};

const statusIcons = {
  pending: <IoTimeOutline className="w-5 h-5" />,
  confirmed: <IoCheckmarkCircle className="w-5 h-5" />,
  active: <IoCarSportOutline className="w-5 h-5" />,
  completed: <IoCheckmarkCircle className="w-5 h-5" />,
  cancelled: <IoCloseCircle className="w-5 h-5" />,
};

export default function BookingsPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { bookings, getBookings, loading, error } = useBookingStore();
  const [filteredBookings, setFilteredBookings] = useState([]);
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedBooking, setSelectedBooking] = useState(null);

  useEffect(() => {
    if (!user) {
      router.push('/login');
      return;
    }
    loadBookings();
  }, [user, router]);

  const loadBookings = async () => {
    const result = await getBookings();
    if (result.success) {
      setFilteredBookings(result.data || []);
    } else {
      toast.error('Failed to load bookings');
    }
  };

  const filterBookings = (status) => {
    setFilterStatus(status);
    if (status === 'all') {
      setFilteredBookings(bookings);
    } else {
      setFilteredBookings(bookings.filter((b) => b.status === status));
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">My Bookings</h1>
          <p className="text-gray-600">View and manage all your vehicle bookings</p>
        </div>

        {/* Filter Tabs */}
        <div className="bg-white rounded-lg shadow mb-8 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Filter by Status</h3>
          <div className="flex flex-wrap gap-3">
            {['all', 'pending', 'confirmed', 'active', 'completed', 'cancelled'].map((status) => (
              <button
                key={status}
                onClick={() => filterBookings(status)}
                className={`px-4 py-2 rounded-full capitalize font-medium transition ${
                  filterStatus === status
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Bookings Grid */}
        {filteredBookings.length === 0 ? (
          <Alert
            type="info"
            message="No bookings found. Start by creating a new booking!"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredBookings.map((booking) => (
              <div
                key={booking._id}
                onClick={() => setSelectedBooking(booking)}
                className="bg-white rounded-lg shadow hover:shadow-lg cursor-pointer transition overflow-hidden"
              >
                {/* Header with Status */}
                <div className={`p-4 ${statusColors[booking.status] || statusColors.pending} border-b`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {statusIcons[booking.status]}
                      <span className="font-semibold capitalize">{booking.status}</span>
                    </div>
                    <span className="text-sm font-medium">#{booking.bookingNumber?.slice(-6)}</span>
                  </div>
                </div>

                {/* Vehicle Info */}
                <div className="p-4">
                  <div className="flex items-center gap-2 mb-4">
                    <IoCarSportOutline className="w-5 h-5 text-blue-600" />
                    <div>
                      <p className="font-semibold text-gray-900">
                        {booking.vehicle?.make} {booking.vehicle?.model}
                      </p>
                      <p className="text-sm text-gray-500">{booking.vehicle?.year}</p>
                    </div>
                  </div>

                  {/* Dates */}
                  <div className="flex items-center gap-2 mb-3 text-sm text-gray-600">
                    <IoCalendarOutline className="w-4 h-4 flex-shrink-0" />
                    <div>
                      <p>
                        {new Date(booking.startDate).toLocaleDateString()} to{' '}
                        {new Date(booking.endDate).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {/* Location */}
                  <div className="flex items-center gap-2 mb-3 text-sm text-gray-600">
                    <IoLocationOutline className="w-4 h-4 flex-shrink-0" />
                    <span>{booking.location || 'Not specified'}</span>
                  </div>

                  {/* Price */}
                  <div className="flex items-center gap-2 text-sm font-semibold text-blue-600">
                    <IoPricetagsOutline className="w-4 h-4" />
                    <span>${booking.pricing?.totalPrice || 0}</span>
                  </div>
                </div>

                {/* Footer Button */}
                <div className="p-4 bg-gray-50 border-t">
                  <button
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                    onClick={() => router.push(`/bookings/${booking._id}`)}
                  >
                    <IoChatbubbleOutline className="w-4 h-4" />
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Booking Detail Modal */}
      {selectedBooking && (
        <BookingDetailModal
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
        />
      )}
    </div>
  );
}

function BookingDetailModal({ booking, onClose }) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b flex justify-between items-center sticky top-0 bg-white">
          <h2 className="text-2xl font-bold text-gray-900">Booking Details</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Booking Number & Status */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500">Booking Number</p>
              <p className="font-semibold text-gray-900">#{booking.bookingNumber}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Status</p>
              <div className={`inline-block px-3 py-1 rounded-full capitalize font-medium text-sm ${statusColors[booking.status]}`}>
                {booking.status}
              </div>
            </div>
          </div>

          {/* Vehicle Details */}
          <div className="border-t pt-4">
            <h3 className="font-semibold text-gray-900 mb-3">Vehicle</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Make & Model</p>
                <p className="font-medium text-gray-900">
                  {booking.vehicle?.make} {booking.vehicle?.model}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Year</p>
                <p className="font-medium text-gray-900">{booking.vehicle?.year}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Category</p>
                <p className="font-medium text-gray-900">{booking.vehicle?.category || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">License Plate</p>
                <p className="font-medium text-gray-900">{booking.vehicle?.licensePlate || 'N/A'}</p>
              </div>
            </div>
          </div>

          {/* Rental Period */}
          <div className="border-t pt-4">
            <h3 className="font-semibold text-gray-900 mb-3">Rental Period</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Start Date</p>
                <p className="font-medium text-gray-900">
                  {new Date(booking.startDate).toLocaleDateString()}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">End Date</p>
                <p className="font-medium text-gray-900">
                  {new Date(booking.endDate).toLocaleDateString()}
                </p>
              </div>
            </div>
          </div>

          {/* Pricing */}
          <div className="border-t pt-4">
            <h3 className="font-semibold text-gray-900 mb-3">Pricing</h3>
            <div className="space-y-2">
              <div className="flex justify-between">
                <p className="text-gray-600">Daily Rate</p>
                <p className="font-medium text-gray-900">${booking.pricing?.dailyRate || 0}</p>
              </div>
              <div className="flex justify-between">
                <p className="text-gray-600">Number of Days</p>
                <p className="font-medium text-gray-900">{booking.pricing?.numberOfDays || 0}</p>
              </div>
              <div className="flex justify-between">
                <p className="text-gray-600">Insurance</p>
                <p className="font-medium text-gray-900">${booking.pricing?.insurance || 0}</p>
              </div>
              <div className="border-t pt-2 flex justify-between">
                <p className="font-semibold text-gray-900">Total Price</p>
                <p className="font-semibold text-blue-600 text-lg">
                  ${booking.pricing?.totalPrice || 0}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 border-t flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
