/**
 * Booking Store (Zustand)
 * Manages bookings and inspections state
 */

import { create } from 'zustand';
import { bookingAPI, inspectionAPI } from '@/lib/apiClient';

export const useBookingStore = create((set, get) => ({
  // State
  bookings: [],
  currentBooking: null,
  loading: false,
  error: null,
  uploadProgress: 0,

  // Get user bookings
  getBookings: async (params = {}) => {
    set({ loading: true, error: null });
    try {
      const response = await bookingAPI.getBookings(params);

      if (!response.success) {
        set({
          loading: false,
          error: response.message || 'Failed to fetch bookings',
        });
        return { success: false };
      }

      const bookings = response.data?.bookings || response.data || [];

      set({
        bookings: Array.isArray(bookings) ? bookings : [],
        loading: false,
      });

      return { success: true, data: bookings };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to fetch bookings';
      set({ loading: false, error: message });
      return { success: false };
    }
  },

  // Get single booking
  getBooking: async (bookingId) => {
    set({ loading: true, error: null });
    try {
      const response = await bookingAPI.getBooking(bookingId);

      if (!response.success) {
        set({ loading: false, error: response.message });
        return { success: false };
      }

      const booking = response.data;

      set({
        currentBooking: booking,
        loading: false,
      });

      return { success: true, data: booking };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to fetch booking';
      set({ loading: false, error: message });
      return { success: false };
    }
  },

  // Submit pre-rental inspection
  submitPreRentalInspection: async (
    bookingId,
    inspectionData,
    files
  ) => {
    set({ loading: true, error: null });
    try {
      const formData = new FormData();

      // Add inspection data
      Object.keys(inspectionData).forEach((key) => {
        formData.append(key, inspectionData[key]);
      });

      // Add files
      if (files && files.length > 0) {
        files.forEach((file) => {
          formData.append('images', file);
        });
      }

      const response = await inspectionAPI.submitPreRentalInspection(
        bookingId,
        formData,
        (progress) => set({ uploadProgress: progress })
      );

      if (!response.success) {
        set({ loading: false, error: response.message });
        return { success: false };
      }

      const inspection = response.data;

      // Update current booking
      if (get().currentBooking?._id === bookingId) {
        set((state) => ({
          currentBooking: {
            ...state.currentBooking,
            preRentalInspection: inspection,
          },
        }));
      }

      set({ loading: false, uploadProgress: 0 });

      return { success: true, data: inspection };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to submit inspection';
      set({ loading: false, error: message, uploadProgress: 0 });
      return { success: false };
    }
  },

  // Submit post-rental inspection
  submitPostRentalInspection: async (
    bookingId,
    inspectionData,
    files
  ) => {
    set({ loading: true, error: null });
    try {
      const formData = new FormData();

      // Add inspection data
      Object.keys(inspectionData).forEach((key) => {
        formData.append(key, inspectionData[key]);
      });

      // Add files
      if (files && files.length > 0) {
        files.forEach((file) => {
          formData.append('images', file);
        });
      }

      const response = await inspectionAPI.submitPostRentalInspection(
        bookingId,
        formData,
        (progress) => set({ uploadProgress: progress })
      );

      if (!response.success) {
        set({ loading: false, error: response.message });
        return { success: false };
      }

      const inspection = response.data;

      // Update current booking
      if (get().currentBooking?._id === bookingId) {
        set((state) => ({
          currentBooking: {
            ...state.currentBooking,
            postRentalInspection: inspection,
          },
        }));
      }

      set({ loading: false, uploadProgress: 0 });

      return { success: true, data: inspection };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to submit inspection';
      set({ loading: false, error: message, uploadProgress: 0 });
      return { success: false };
    }
  },

  // Cancel booking
  cancelBooking: async (bookingId, reason) => {
    set({ loading: true, error: null });
    try {
      const response = await bookingAPI.cancelBooking(bookingId, reason);

      if (!response.success) {
        set({ loading: false, error: response.message });
        return { success: false };
      }

      const booking = response.data;

      // Update bookings list
      set((state) => ({
        bookings: state.bookings.map((b) =>
          b._id === bookingId ? booking : b
        ),
        loading: false,
      }));

      return { success: true, data: booking };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to cancel booking';
      set({ loading: false, error: message });
      return { success: false };
    }
  },

  // Set upload progress
  setUploadProgress: (progress) => {
    set({ uploadProgress: progress });
  },

  // Clear error
  clearError: () => {
    set({ error: null });
  },
}));
