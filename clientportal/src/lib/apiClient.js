/**
 * API Client using Next.js built-in fetch
 * Handles all HTTP requests without external dependencies
 * Uses local proxy to avoid CORS issues
 */

const API_BASE_URL = '/api'; // Use local proxy instead of direct backend URL

/**
 * @typedef {Object} ApiResponse
 * @property {boolean} success
 * @property {string} [message]
 * @property {*} [data]
 * @property {string} [error]
 */

/**
 * @typedef {Object} ApiErrorResponse
 * @property {false} success
 * @property {string} message
 * @property {string} [error]
 */

/**
 * Fetch wrapper with error handling
 */
async function apiFetch(endpoint, options = {}) {
  try {
    // Get token from session storage or cookies
    let token = null;
    if (typeof window !== 'undefined') {
      token = sessionStorage.getItem('authToken');
    }

    const url = `${API_BASE_URL}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    // Add authorization header if token exists
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Handle 401 Unauthorized
    if (response.status === 401) {
      // Clear auth and redirect to login
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('user');
        window.location.href = '/login';
      }
      return {
        success: false,
        message: 'Unauthorized',
      };
    }

    // Parse response - handle both JSON and plain text responses
    let data;
    const contentType = response.headers.get('content-type');
    
    if (contentType && contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch (parseError) {
        return {
          success: false,
          message: 'Invalid JSON response from server',
          error: parseError.message,
        };
      }
    } else {
      // Handle plain text or other responses
      const text = await response.text();
      if (!response.ok) {
        return {
          success: false,
          message: text || 'API Error',
          error: `HTTP ${response.status}`,
        };
      }
      return {
        success: true,
        data: text,
      };
    }

    if (!response.ok) {
      return {
        success: false,
        message: data.message || 'API Error',
        error: data.error,
      };
    }

    return data;
  } catch (error) {
    console.error('API Error:', error);
    return {
      success: false,
      message: 'Network error',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Upload files with FormData
 */
async function apiUploadFiles(endpoint, formData, onProgress) {
  try {
    let token = null;
    if (typeof window !== 'undefined') {
      token = sessionStorage.getItem('authToken');
    }

    const url = `${API_BASE_URL}${endpoint}`;
    const headers = {};

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const xhr = new XMLHttpRequest();

    // Progress tracking
    if (onProgress) {
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          const progress = (e.loaded / e.total) * 100;
          onProgress(progress);
        }
      });
    }

    return new Promise((resolve) => {
      xhr.addEventListener('load', () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 400 && xhr.status !== 401) {
            resolve({
              success: false,
              message: data.message || 'Upload failed',
              error: data.error,
            });
          } else {
            resolve(data);
          }
        } catch (parseError) {
          // If JSON parsing fails, return the raw response
          if (xhr.status >= 400) {
            resolve({
              success: false,
              message: xhr.responseText || `Upload failed (HTTP ${xhr.status})`,
              error: 'Invalid JSON response',
            });
          } else {
            resolve({
              success: false,
              message: 'Invalid response format',
              error: parseError.message,
            });
          }
        }
      });

      xhr.addEventListener('error', () => {
        resolve({
          success: false,
          message: 'Network error',
        });
      });

      xhr.open('POST', url);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.send(formData);
    });
  } catch (error) {
    console.error('Upload Error:', error);
    return {
      success: false,
      message: 'Upload failed',
    };
  }
}

/**
 * Auth API calls
 */
export const authAPI = {
  /** Customer Mongo + JWT via Firebase UID (same as mobile `POST /users/auth/register`). */
  registerCustomer: (body) =>
    apiFetch('/users/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (credentials) =>
    apiFetch('/users/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  getMe: () =>
    apiFetch('/users/me', {
      method: 'GET',
    }),

  updateProfile: (data) =>
    apiFetch('/users/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateDriverLicense: (data) =>
    apiFetch('/users/driver-license', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  // Submit driver license verification request (creates admin request)
  submitDriverLicenseRequest: (data) =>
    apiFetch('/requests/driver-license', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

/**
 * Booking API calls
 */
export const bookingAPI = {
  createBooking: (body) =>
    apiFetch('/bookings', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getBookings: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiFetch(`/bookings?${query}`, { method: 'GET' });
  },

  getBooking: (id) =>
    apiFetch(`/bookings/${id}`, { method: 'GET' }),

  cancelBooking: (id, reason) =>
    apiFetch(`/bookings/${id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    }),
};

/**
 * Stripe PaymentIntent (server creates intent; client confirms with Elements)
 */
export const paymentAPI = {
  createIntent: (paymentId) =>
    apiFetch(`/payments/${paymentId}/create-intent`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};

/**
 * Customer spending (completed Payment records)
 */
export const analyticsAPI = {
  getSpending: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return apiFetch(`/users/analytics/spending?${q}`, { method: 'GET' });
  },
};

/**
 * Inspection API calls
 */
export const inspectionAPI = {
  submitPreRentalInspection: (bookingId, formData, onProgress) =>
    apiUploadFiles(`/damage/pre-rental/${bookingId}`, formData, onProgress),

  submitPostRentalInspection: (bookingId, formData, onProgress) =>
    apiUploadFiles(`/damage/post-rental/${bookingId}`, formData, onProgress),

  getInspectionReport: (bookingId) =>
    apiFetch(`/damage/comparison/${bookingId}`, {
      method: 'GET',
    }),
};

export default apiFetch;
