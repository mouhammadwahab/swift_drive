/**
 * useAuth Hook
 * Custom hook for accessing auth state and methods
 */

import { useAuthStore } from '@/store/authStore';

export function useAuth() {
  return useAuthStore((state) => ({
    user: state.user,
    token: state.token,
    isAuthenticated: state.isAuthenticated,
    loading: state.loading,
    error: state.error,
    loginUser: state.loginUser,
    fetchUserProfile: state.fetchUserProfile,
    updateProfile: state.updateProfile,
    updateDriverLicense: state.updateDriverLicense,
    getUserStats: state.getUserStats,
    logoutUser: state.logoutUser,
    clearError: state.clearError,
  }));
}

/**
 * useBooking Hook
 * Custom hook for accessing booking state and methods
 */

import { useBookingStore } from '@/store/bookingStore';

export function useBooking() {
  return useBookingStore((state) => ({
    bookings: state.bookings,
    currentBooking: state.currentBooking,
    loading: state.loading,
    error: state.error,
    uploadProgress: state.uploadProgress,
    getBookings: state.getBookings,
    getBooking: state.getBooking,
    submitPreRentalInspection: state.submitPreRentalInspection,
    submitPostRentalInspection: state.submitPostRentalInspection,
    cancelBooking: state.cancelBooking,
    setUploadProgress: state.setUploadProgress,
    clearError: state.clearError,
  }));
}

/**
 * useFormState Hook
 * Custom hook for form state management
 */

import { useState, useCallback } from 'react';

export function useFormState(initialValues) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = useCallback((e) => {
    const { name, value, type, checked } = e.target;
    setValues((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  }, []);

  const handleBlur = useCallback((e) => {
    const { name } = e.target;
    setTouched((prev) => ({
      ...prev,
      [name]: true,
    }));
  }, []);

  const handleSubmit = useCallback(
    (onSubmit) => async (e) => {
      e.preventDefault();
      setIsSubmitting(true);
      try {
        await onSubmit(values);
      } finally {
        setIsSubmitting(false);
      }
    },
    [values]
  );

  const resetForm = useCallback(() => {
    setValues(initialValues);
    setErrors({});
    setTouched({});
  }, [initialValues]);

  const setFieldValue = useCallback((field, value) => {
    setValues((prev) => ({
      ...prev,
      [field]: value,
    }));
  }, []);

  const setFieldError = useCallback((field, error) => {
    setErrors((prev) => ({
      ...prev,
      [field]: error,
    }));
  }, []);

  return {
    values,
    errors,
    touched,
    isSubmitting,
    handleChange,
    handleBlur,
    handleSubmit,
    resetForm,
    setFieldValue,
    setFieldError,
    setValues,
    setErrors,
  };
}
