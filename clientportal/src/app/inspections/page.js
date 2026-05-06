'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { Navbar } from '@/components/Navbar';
import { Spinner } from '@/components/Spinner';
import { Alert } from '@/components/Alert';
import {
  IoImageOutline,
  IoCalendarOutline,
  IoLocationOutline,
  IoCheckmarkCircle,
  IoCloseCircle,
  IoCarSportOutline,
  IoCameraOutline,
} from 'react-icons/io5';
import toast from 'react-hot-toast';

export default function InspectionsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuthStore();
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedInspection, setSelectedInspection] = useState(null);
  const [filterType, setFilterType] = useState('all');

  useEffect(() => {
    if (!user) {
      router.push('/login');
      return;
    }
    loadInspections();
  }, [user, router]);

  const loadInspections = async () => {
    setLoading(true);
    try {
      // Mock data - replace with actual API call
      const mockInspections = [
        {
          _id: '1',
          type: 'pre-rental',
          bookingId: 'BOOK001',
          vehicle: { make: 'Toyota', model: 'Camry', year: 2022 },
          date: new Date().toISOString(),
          mileage: 45000,
          fuelLevel: 'Full',
          condition: 'Good',
          images: ['img1.jpg', 'img2.jpg'],
          notes: 'Vehicle in excellent condition',
          status: 'completed',
        },
        {
          _id: '2',
          type: 'post-rental',
          bookingId: 'BOOK001',
          vehicle: { make: 'Toyota', model: 'Camry', year: 2022 },
          date: new Date(Date.now() + 86400000).toISOString(),
          mileage: 45150,
          fuelLevel: '3/4 Full',
          condition: 'Good',
          images: ['img3.jpg', 'img4.jpg'],
          notes: 'No damage detected',
          status: 'completed',
          damageReport: { damage: false, details: [] },
        },
      ];
      setInspections(mockInspections);
    } catch (error) {
      toast.error('Failed to load inspections');
    } finally {
      setLoading(false);
    }
  };

  const filterInspections = (type) => {
    setFilterType(type);
  };

  const filteredInspections =
    filterType === 'all'
      ? inspections
      : inspections.filter((i) => i.type === filterType);

  if (loading || authLoading) return <Spinner />;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Inspection History</h1>
          <p className="text-gray-600">View all pre-rental and post-rental inspections</p>
        </div>

        {/* Filter Tabs */}
        <div className="bg-white rounded-lg shadow mb-8 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Filter by Type</h3>
          <div className="flex flex-wrap gap-3">
            {[
              { value: 'all', label: 'All Inspections' },
              { value: 'pre-rental', label: 'Pre-Rental' },
              { value: 'post-rental', label: 'Post-Rental' },
            ].map((option) => (
              <button
                key={option.value}
                onClick={() => filterInspections(option.value)}
                className={`px-4 py-2 rounded-full font-medium transition ${
                  filterType === option.value
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Inspections Timeline */}
        {filteredInspections.length === 0 ? (
          <Alert
            type="info"
            message="No inspections found. Complete a booking to start adding inspections."
          />
        ) : (
          <div className="space-y-6">
            {filteredInspections.map((inspection, index) => (
              <div
                key={inspection._id}
                className="bg-white rounded-lg shadow hover:shadow-lg transition cursor-pointer"
                onClick={() => setSelectedInspection(inspection)}
              >
                <div className="p-6">
                  {/* Timeline Connector */}
                  {index < filteredInspections.length - 1 && (
                    <div className="absolute left-6 top-full h-4 border-l-2 border-gray-300" />
                  )}

                  <div className="flex gap-6">
                    {/* Timeline Dot */}
                    <div className="flex flex-col items-center">
                      <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center font-semibold flex-shrink-0">
                        {index + 1}
                      </div>
                    </div>

                    {/* Inspection Details */}
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`px-3 py-1 rounded-full text-sm font-medium ${
                              inspection.type === 'pre-rental'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-green-100 text-green-800'
                            }`}
                          >
                            {inspection.type === 'pre-rental'
                              ? 'Pre-Rental'
                              : 'Post-Rental'}
                          </div>
                          <span className="text-sm text-gray-500">
                            {new Date(inspection.date).toLocaleDateString()}{' '}
                            {new Date(inspection.date).toLocaleTimeString()}
                          </span>
                        </div>
                        {inspection.status === 'completed' ? (
                          <IoCheckmarkCircle className="w-5 h-5 text-green-600" />
                        ) : (
                          <IoCloseCircle className="w-5 h-5 text-gray-400" />
                        )}
                      </div>

                      {/* Vehicle & Details Grid */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                        <div>
                          <p className="text-xs text-gray-500 uppercase tracking-wide">Vehicle</p>
                          <p className="font-medium text-gray-900">
                            {inspection.vehicle?.make} {inspection.vehicle?.model}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 uppercase tracking-wide">Mileage</p>
                          <p className="font-medium text-gray-900">{inspection.mileage} km</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 uppercase tracking-wide">Fuel Level</p>
                          <p className="font-medium text-gray-900">{inspection.fuelLevel}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 uppercase tracking-wide">Condition</p>
                          <p className="font-medium text-gray-900">{inspection.condition}</p>
                        </div>
                      </div>

                      {/* Images */}
                      <div className="flex gap-2 mb-3">
                        <IoCameraOutline className="w-5 h-5 text-gray-500 flex-shrink-0" />
                        <p className="text-sm text-gray-600">
                          {inspection.images?.length || 0} images uploaded
                        </p>
                      </div>

                      {/* Notes */}
                      {inspection.notes && (
                        <p className="text-sm text-gray-600 italic border-l-2 border-gray-300 pl-3">
                          "{inspection.notes}"
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inspection Detail Modal */}
      {selectedInspection && (
        <InspectionDetailModal
          inspection={selectedInspection}
          onClose={() => setSelectedInspection(null)}
        />
      )}
    </div>
  );
}

function InspectionDetailModal({ inspection, onClose }) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b flex justify-between items-center sticky top-0 bg-white">
          <h2 className="text-2xl font-bold text-gray-900">
            {inspection.type === 'pre-rental' ? 'Pre-Rental' : 'Post-Rental'} Inspection
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Basic Info */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500">Date & Time</p>
              <p className="font-medium text-gray-900">
                {new Date(inspection.date).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Status</p>
              <div className="inline-block px-3 py-1 rounded-full bg-green-100 text-green-800 text-sm font-medium">
                Completed
              </div>
            </div>
          </div>

          {/* Vehicle Details */}
          <div className="border-t pt-4">
            <h3 className="font-semibold text-gray-900 mb-3">Vehicle Details</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Make & Model</p>
                <p className="font-medium text-gray-900">
                  {inspection.vehicle?.make} {inspection.vehicle?.model}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Year</p>
                <p className="font-medium text-gray-900">{inspection.vehicle?.year}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Mileage</p>
                <p className="font-medium text-gray-900">{inspection.mileage} km</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Fuel Level</p>
                <p className="font-medium text-gray-900">{inspection.fuelLevel}</p>
              </div>
            </div>
          </div>

          {/* Condition */}
          <div className="border-t pt-4">
            <h3 className="font-semibold text-gray-900 mb-3">Vehicle Condition</h3>
            <p className="text-gray-600">{inspection.condition}</p>
          </div>

          {/* Images */}
          <div className="border-t pt-4">
            <h3 className="font-semibold text-gray-900 mb-3">Inspection Images</h3>
            <div className="grid grid-cols-2 gap-4">
              {inspection.images?.map((img, idx) => (
                <div
                  key={idx}
                  className="bg-gray-200 rounded-lg p-4 text-center text-gray-500"
                >
                  <IoImageOutline className="w-8 h-8 mx-auto mb-2" />
                  <p className="text-sm">{img}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Notes */}
          {inspection.notes && (
            <div className="border-t pt-4">
              <h3 className="font-semibold text-gray-900 mb-3">Notes</h3>
              <p className="text-gray-600">{inspection.notes}</p>
            </div>
          )}
        </div>

        <div className="p-6 border-t">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
