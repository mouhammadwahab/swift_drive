/**
 * Session Management Utility
 * Handles user session and authentication tokens
 * Uses both sessionStorage (browser) and server-side cookies
 */

/**
 * @typedef {Object} User
 * @property {string} _id
 * @property {string} email
 * @property {string} firstName
 * @property {string} lastName
 * @property {string} [phone]
 * @property {Object} [address]
 * @property {string} [address.city]
 * @property {string} [address.country]
 * @property {*} [driverLicense]
 */

/**
 * @typedef {Object} Session
 * @property {string} token
 * @property {User} user
 */

/**
 * Session utility - works in browser
 */
export const session = {
  /**
   * Set session data
   */
  setSession: (token, user) => {
    if (typeof window === 'undefined') return;
    
    try {
      sessionStorage.setItem('authToken', token);
      sessionStorage.setItem('token', token);
      sessionStorage.setItem('user', JSON.stringify(user));
      
      // Also set as cookie via API route for server-side access
      fetch('/api/auth/set-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, user }),
      }).catch(console.error);
    } catch (error) {
      console.error('Failed to set session:', error);
    }
  },

  /**
   * Get session token
   */
  getToken: () => {
    if (typeof window === 'undefined') return null;
    try {
      return sessionStorage.getItem('authToken') || sessionStorage.getItem('token');
    } catch {
      return null;
    }
  },

  /**
   * Get session user
   */
  getUser: () => {
    if (typeof window === 'undefined') return null;
    try {
      const user = sessionStorage.getItem('user');
      return user ? JSON.parse(user) : null;
    } catch {
      return null;
    }
  },

  /**
   * Update user in session
   */
  updateUser: (user) => {
    if (typeof window === 'undefined') return;
    try {
      const currentUser = session.getUser();
      if (currentUser) {
        const updatedUser = { ...currentUser, ...user };
        sessionStorage.setItem('user', JSON.stringify(updatedUser));
      }
    } catch (error) {
      console.error('Failed to update user:', error);
    }
  },

  /**
   * Check if session exists
   */
  hasSession: () => {
    if (typeof window === 'undefined') return false;
    try {
      return !!(sessionStorage.getItem('authToken') || sessionStorage.getItem('token'));
    } catch {
      return false;
    }
  },

  /**
   * Clear session
   */
  clearSession: () => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.removeItem('authToken');
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('user');
      
      // Clear server-side cookies via API route
      fetch('/api/auth/clear-session', { method: 'POST' }).catch(
        console.error
      );
    } catch (error) {
      console.error('Failed to clear session:', error);
    }
  },

  /**
   * Validate token (basic check)
   */
  isTokenValid: () => {
    const token = session.getToken();
    if (!token) return false;

    try {
      // Basic JWT validation - check if token has 3 parts
      const parts = token.split('.');
      if (parts.length !== 3) return false;

      // Decode and check expiry
      const payload = JSON.parse(atob(parts[1]));
      const expiryTime = payload.exp * 1000;
      
      return Date.now() < expiryTime;
    } catch {
      return false;
    }
  },
};

export default session;
