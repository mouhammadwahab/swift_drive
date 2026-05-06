/**
 * Service provider (showroom) session — separate from customer auth.
 */

const SP_TOKEN = 'spToken';
const SP_USER = 'spUser';

export const spSession = {
  setSession(token, user) {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(SP_TOKEN, token);
      sessionStorage.setItem(SP_USER, JSON.stringify(user ?? {}));
    } catch (e) {
      console.error('spSession.setSession', e);
    }
  },

  getToken() {
    if (typeof window === 'undefined') return null;
    try {
      return sessionStorage.getItem(SP_TOKEN);
    } catch {
      return null;
    }
  },

  getUser() {
    if (typeof window === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem(SP_USER);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  hasSession() {
    return !!this.getToken();
  },

  /** Shallow-merge into stored showroom user (e.g. after profile PUT). */
  updateUser(partial) {
    if (typeof window === 'undefined') return;
    const t = this.getToken();
    const u = this.getUser();
    if (!t || !u) return;
    try {
      sessionStorage.setItem(SP_USER, JSON.stringify({ ...u, ...partial }));
    } catch (e) {
      console.error('spSession.updateUser', e);
    }
  },

  clearSession() {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.removeItem(SP_TOKEN);
      sessionStorage.removeItem(SP_USER);
    } catch (e) {
      console.error('spSession.clearSession', e);
    }
  },
};

export default spSession;
