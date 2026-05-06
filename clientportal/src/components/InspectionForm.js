'use client';

import { useState } from 'react';
import { useBookingStore } from '@/store/bookingStore';
import { ImageUploader } from './ImageUploader';
import toast from 'react-hot-toast';

/**
 * Inspection Form Component
 * Handles pre-rental and post-rental inspections with image uploads
 */
export function InspectionForm({ bookingId, type = 'pre-rental' }) {
  const { submitPreRentalInspection, submitPostRentalInspection, loading } =
    useBookingStore();

  const [formData, setFormData] = useState({
    mileage: '',
    fuelLevel: 100,
    notes: '',
  });

  const [selectedImages, setSelectedImages] = useState([]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.mileage) {
      toast.error('Please enter the current mileage');
      return;
    }

    if (selectedImages.length === 0) {
      toast.error('Please upload at least one image');
      return;
    }

    try {
      const result =
        type === 'pre-rental'
          ? await submitPreRentalInspection(bookingId, formData, selectedImages)
          : await submitPostRentalInspection(bookingId, formData, selectedImages);

      if (result.success) {
        toast.success(
          `${type === 'pre-rental' ? 'Pre' : 'Post'}-rental inspection submitted successfully!`
        );
        // Reset form
        setFormData({
          mileage: '',
          fuelLevel: 100,
          notes: '',
        });
        setSelectedImages([]);
      } else {
        toast.error(result.error);
      }
    } catch (error) {
      toast.error('Failed to submit inspection');
      console.error(error);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow-md">
      <h3 className="text-xl font-semibold mb-6 capitalize">
        {type} Rental Inspection
      </h3>

      {/* Mileage */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Current Mileage (km)
        </label>
        <input
          type="number"
          name="mileage"
          value={formData.mileage}
          onChange={handleInputChange}
          required
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder="Enter current odometer reading"
        />
      </div>

      {/* Fuel Level */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Fuel Level (%)
        </label>
        <input
          type="number"
          name="fuelLevel"
          value={formData.fuelLevel}
          onChange={handleInputChange}
          min="0"
          max="100"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>

      {/* Notes */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Additional Notes
        </label>
        <textarea
          name="notes"
          value={formData.notes}
          onChange={handleInputChange}
          rows="4"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder="Add any additional observations or damage notes..."
        />
      </div>

      {/* Image Uploader */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Vehicle Images (Required)
        </label>
        <ImageUploader
          onImagesSelected={setSelectedImages}
          maxImages={10}
        />
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        disabled={loading}
        className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:bg-gray-400"
      >
        {loading ? 'Submitting...' : 'Submit Inspection'}
      </button>
    </form>
  );
}

export default InspectionForm;
