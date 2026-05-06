import Cookies from 'js-cookie';

const AUTH_TOKEN_KEY = 'authToken';
const USER_KEY = 'user';
const FIREBASE_UID_KEY = 'firebaseUid';

/**
 * Authentication storage helper functions
 */
export const authStorage = {
  // Get token
  getToken: () => Cookies.get(AUTH_TOKEN_KEY),

  // Set token
  setToken: (token) => {
    Cookies.set(AUTH_TOKEN_KEY, token, {
      expires: 7,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
    });
  },

  // Remove token
  removeToken: () => {
    Cookies.remove(AUTH_TOKEN_KEY);
  },

  // Get user
  getUser: () => {
    const user = Cookies.get(USER_KEY);
    return user ? JSON.parse(user) : null;
  },

  // Set user
  setUser: (user) => {
    Cookies.set(USER_KEY, JSON.stringify(user), {
      expires: 7,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
    });
  },

  // Remove user
  removeUser: () => {
    Cookies.remove(USER_KEY);
  },

  // Get Firebase UID
  getFirebaseUid: () => Cookies.get(FIREBASE_UID_KEY),

  // Set Firebase UID
  setFirebaseUid: (uid) => {
    Cookies.set(FIREBASE_UID_KEY, uid, {
      expires: 30,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
    });
  },

  // Clear all auth data
  clearAuth: () => {
    Cookies.remove(AUTH_TOKEN_KEY);
    Cookies.remove(USER_KEY);
    Cookies.remove(FIREBASE_UID_KEY);
  },

  // Check if authenticated
  isAuthenticated: () => {
    return !!Cookies.get(AUTH_TOKEN_KEY);
  },
};

/**
 * Create mock Firebase authentication
 * In production, integrate with real Firebase
 */
export const firebaseAuth = {
  // Mock sign up
  signUp: async (email, password, firstName, lastName) => {
    // In production, use real Firebase Authentication
    return {
      uid: `firebase_${Date.now()}`,
      email,
      displayName: `${firstName} ${lastName}`,
    };
  },

  // Mock sign in
  signIn: async (email, password) => {
    // In production, use real Firebase Authentication
    return {
      uid: `firebase_${Date.now()}`,
      email,
      displayName: 'User',
    };
  },

  // Mock sign out
  signOut: async () => {
    return true;
  },

  // Get current user
  getCurrentUser: () => {
    // In production, get from real Firebase
    return null;
  },
};

/**
 * Validate auth token
 */
export const isValidToken = (token) => {
  if (!token) return false;
  try {
    const decoded = JSON.parse(atob(token.split('.')[1]));
    return decoded.exp * 1000 > Date.now();
  } catch (error) {
    return false;
  }
};
