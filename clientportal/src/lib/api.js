import axios from 'axios';
import Cookies from 'js-cookie';

const API_URL = '/api'; // Use local proxy instead of external backend URL

/**
 * Create API client with interceptors
 */
const createApiClient = () => {
  const client = axios.create({
    baseURL: API_URL,
    timeout: 10000,
  });

  // Request interceptor - attach token
  client.interceptors.request.use(
    (config) => {
      const token = Cookies.get('authToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  // Response interceptor - handle errors
  client.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401) {
        // Unauthorized - clear token and redirect to login
        Cookies.remove('authToken');
        Cookies.remove('user');
        window.location.href = '/login';
      }
      return Promise.reject(error);
    }
  );

  return client;
};

const apiClient = createApiClient();

/**
 * Auth API calls
 */
export const authAPI = {
  registerCustomer: (body) =>
    apiClient.post('/users/auth/register', body),

  // Get profile by Firebase UID
  getProfileByFirebaseUid: (firebaseUid) =>
    apiClient.get(`/users/profile/firebase/${firebaseUid}`),

  // Get current user profile (protected)
  getMe: () =>
    apiClient.get('/users/me'),

  // Update profile
  updateProfile: (data) =>
    apiClient.put('/users/profile', data),

  // Update driver license
  updateDriverLicense: (data) =>
    apiClient.put('/users/driver-license', data),

  // Get user statistics
  getUserStats: () =>
    apiClient.get('/users/statistics'),

  // Delete account
  deleteAccount: () =>
    apiClient.delete('/users/account'),
};

/**
 * Booking API calls
 */
export const bookingAPI = {
  // Create booking
  createBooking: (data) =>
    apiClient.post('/bookings', data),

  // Get user bookings
  getBookings: (params) =>
    apiClient.get('/bookings', { params }),

  // Get single booking
  getBooking: (id) =>
    apiClient.get(`/bookings/${id}`),

  // Cancel booking
  cancelBooking: (id, data) =>
    apiClient.patch(`/bookings/${id}/cancel`, data),

  // Get booking summary
  getBookingSummary: (id) =>
    apiClient.get(`/bookings/${id}/summary`),
};

/**
 * Damage Detection / Inspection API calls
 */
export const inspectionAPI = {
  // Check health
  checkHealth: () => apiClient.get('/damage/health'),

  // Detect damage from image
  detectDamage: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return apiClient.post('/damage/detect', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Submit pre-rental inspection
  submitPreRentalInspection: (bookingId, data, files) => {
    const formData = new FormData();
    formData.append('mileage', data.mileage);
    formData.append('fuelLevel', data.fuelLevel);
    formData.append('notes', data.notes || '');

    files.forEach((file) => {
      formData.append('images', file);
    });

    return apiClient.post(`/damage/pre-rental/${bookingId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Submit post-rental inspection
  submitPostRentalInspection: (bookingId, data, files) => {
    const formData = new FormData();
    formData.append('mileage', data.mileage);
    formData.append('fuelLevel', data.fuelLevel);
    formData.append('notes', data.notes || '');

    files.forEach((file) => {
      formData.append('images', file);
    });

    return apiClient.post(`/damage/post-rental/${bookingId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Comparison + inspection snapshot (customer or provider JWT)
  getInspectionReport: (bookingId) => apiClient.get(`/damage/comparison/${bookingId}`),
};

/**
 * Vehicle API calls
 */
export const vehicleAPI = {
  // Get available vehicles
  getAvailableVehicles: (params) =>
    apiClient.get('/vehicles', { params }),

  // Get vehicle details
  getVehicle: (id) =>
    apiClient.get(`/vehicles/${id}`),

  // Check availability
  checkAvailability: (data) =>
    apiClient.post('/bookings/check-availability', data),
};

export default apiClient;
