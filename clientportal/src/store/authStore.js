/**
 * Auth Store (Zustand)
 * Manages authentication state and user data
 */

import { create } from 'zustand';
import { session } from '@/lib/session';
import { authAPI } from '@/lib/apiClient';

export const useAuthStore = create((set, get) => ({
  // State
  user: null,
  token: null,
  loading: false,
  error: null,
  isAuthenticated: false,

  // Initialize auth from session
  initializeAuth: async () => {
    try {
      if (!session.hasSession()) {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        });
        return;
      }

      const token = session.getToken();
      const user = session.getUser();

      if (token && user) {
        set({
          token,
          user,
          isAuthenticated: true,
          error: null,
        });
      } else {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        });
      }
    } catch (error) {
      console.error('Auth initialization error:', error);
      set({
        user: null,
        token: null,
        isAuthenticated: false,
      });
    }
  },

  /**
   * Customer sign-up: Firebase Auth (web) + backend register (identity + address; license later).
   */
  registerCustomer: async (userData) => {
    set({ loading: true, error: null });
    let firebaseCred = null;
    const rollbackFirebaseUser = async () => {
      if (!firebaseCred?.user) return;
      try {
        const { deleteUser } = await import('firebase/auth');
        await deleteUser(firebaseCred.user);
      } catch {
        /* ignore */
      }
    };
    try {
      const { getFirebaseAuth } = await import('@/lib/firebaseClient');
      const { createUserWithEmailAndPassword, updateProfile } = await import(
        'firebase/auth'
      );
      const auth = getFirebaseAuth();
      firebaseCred = await createUserWithEmailAndPassword(
        auth,
        userData.email,
        userData.password
      );
      await updateProfile(firebaseCred.user, {
        displayName: `${userData.firstName} ${userData.lastName}`.trim(),
      });
      const phoneDigits = String(userData.phone || '').replace(/\D/g, '');
      const response = await authAPI.registerCustomer({
        firebaseUid: firebaseCred.user.uid,
        email: userData.email,
        firstName: userData.firstName,
        lastName: userData.lastName,
        phone: phoneDigits,
        dateOfBirth: userData.dateOfBirth,
        address: {
          street: userData.address.street,
          city: userData.address.city,
          state: userData.address.state,
          country: userData.address.country,
          zipCode: userData.address.zipCode,
        },
      });

      if (!response.success) {
        await rollbackFirebaseUser();
        const err = response.error;
        let errorMsg = response.message || 'Registration failed';
        if (
          err &&
          typeof err === 'object' &&
          err.code === 'REGISTER_INCOMPLETE' &&
          Array.isArray(err.missingProfileFields) &&
          err.missingProfileFields.length
        ) {
          errorMsg = `${errorMsg} Missing fields: ${err.missingProfileFields.join(', ')}.`;
        }
        set({
          loading: false,
          error: errorMsg,
        });
        return { success: false, error: errorMsg };
      }

      const token = response.data?.accessToken || response.data?.token;
      const user = response.data?.user;

      if (!token || !user) {
        await rollbackFirebaseUser();
        set({
          loading: false,
          error: 'Invalid response format',
        });
        return { success: false, error: 'Invalid response format' };
      }

      session.setSession(token, user);

      set({
        user,
        token,
        isAuthenticated: true,
        loading: false,
        error: null,
      });

      return { success: true, user };
    } catch (error) {
      await rollbackFirebaseUser();
      const message =
        error instanceof Error ? error.message : 'Registration failed';
      set({
        loading: false,
        error: message,
      });
      return { success: false, error: message };
    }
  },

  // Login user
  loginUser: async (_firebaseUid, userData) => {
    set({ loading: true, error: null });
    try {
      let response;

      if (userData.email && userData.password && !userData.firstName) {
        response = await authAPI.login(userData);
      } else {
        set({
          loading: false,
          error: 'Use registerCustomer for sign-up',
        });
        return { success: false, error: 'Invalid sign-up flow' };
      }

      if (!response.success) {
        set({
          loading: false,
          error: response.message || 'Login failed',
        });
        return { success: false, error: response.message };
      }

      const token = response.data.accessToken || response.data.token;
      const user = response.data.user;

      if (!token || !user) {
        set({
          loading: false,
          error: 'Invalid response format',
        });
        return { success: false, error: 'Invalid response format' };
      }

      // Set session
      session.setSession(token, user);

      set({
        user,
        token,
        isAuthenticated: true,
        loading: false,
        error: null,
      });

      return { success: true, user };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Login failed';
      set({
        loading: false,
        error: message,
      });
      return { success: false, error: message };
    }
  },

  // Fetch user profile
  fetchUserProfile: async () => {
    set({ loading: true });
    try {
      const response = await authAPI.getMe();

      if (!response.success) {
        set({ loading: false, error: response.message });
        return { success: false };
      }

      const user = response.data.user || response.data;
      session.updateUser(user);

      set({
        user,
        loading: false,
        error: null,
      });

      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to fetch profile';
      set({ loading: false, error: message });
      return { success: false };
    }
  },

  // Update profile (avoid toggling global `loading` so the rest of the page stays usable)
  updateProfile: async (data) => {
    set({ error: null });
    try {
      const response = await authAPI.updateProfile(data);

      if (!response.success) {
        const msg = response.message || 'Update failed';
        set({ error: msg });
        return { success: false, error: msg };
      }

      const user = response.data?.user || response.data;
      if (user) {
        session.updateUser(user);
        set({ user, error: null });
      }

      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Update failed';
      set({ error: message });
      return { success: false, error: message };
    }
  },

  // Update driver license
  updateDriverLicense: async (data) => {
    set({ loading: true, error: null });
    try {
      const requestPayload = {
        licenseNumber: data.number,
        licenseExpiry: data.expiryDate,
        issueDate: data.issueDate || new Date().toISOString().slice(0, 10),
        licenseType: data.licenseType || 'B',
        issueCountry: data.issuingCountry,
        issueState: data.issueState || '',
        licenseImage: data.licenseImage || undefined,
      };

      // Submit a driver license verification request so admin can approve it
      const response = await authAPI.submitDriverLicenseRequest(requestPayload);

      if (!response.success) {
        set({ loading: false, error: response.message || 'Update failed' });
        return { success: false };
      }

      // Refresh the user profile from server (server syncs user.driverLicense on request submission)
      const fetchResult = await get().fetchUserProfile();

      set({ loading: false, error: null });
      return fetchResult;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Update failed';
      set({ loading: false, error: message });
      return { success: false };
    }
  },

  // Logout
  logoutUser: () => {
    session.clearSession();
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      error: null,
    });
  },

  // Clear error
  clearError: () => {
    set({ error: null });
  },
}));
