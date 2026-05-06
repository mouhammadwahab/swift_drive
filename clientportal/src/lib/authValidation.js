/** Shared rules for customer + showroom auth forms */

/** Basic shape; [validateEmail] adds length, single @, domain, and TLD checks. */
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Email: required, trimmed, RFC-style checks (no spaces, plausible domain + TLD).
 */
export function validateEmail(email) {
  const v = String(email ?? '').trim();
  if (!v) return 'Email is required';
  if (/\s/.test(v)) return 'Email must not contain spaces';
  if (v.length > 254) return 'Email is too long';
  if (!EMAIL_REGEX.test(v)) return 'Enter a valid email address';

  const at = v.indexOf('@');
  if (at <= 0 || at !== v.lastIndexOf('@')) return 'Enter a valid email address';

  const local = v.slice(0, at);
  const domain = v.slice(at + 1);
  if (local.length > 64) return 'Enter a valid email address';
  if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) {
    return 'Enter a valid email address';
  }
  const tld = domain.split('.').pop() || '';
  if (tld.length < 2 || !/^[a-zA-Z]+$/.test(tld)) {
    return 'Enter a valid email address';
  }

  return null;
}

/** Sign-in only: required + reasonable max length (server validates correctness). */
export function validateLoginPassword(password) {
  const s = password == null ? '' : String(password);
  if (s.length === 0) return 'Password is required';
  if (s.length > 512) return 'Password is too long';
  return null;
}

/** Sign-up / password reset style: matches common backend expectations. */
const SIGNUP_PASSWORD_MIN = 8;
const SIGNUP_PASSWORD_MAX = 128;

export function validateSignupPassword(password) {
  const v = String(password ?? '');
  if (!v) return 'Password is required';
  if (v.length < SIGNUP_PASSWORD_MIN) {
    return `Password must be at least ${SIGNUP_PASSWORD_MIN} characters`;
  }
  if (v.length > SIGNUP_PASSWORD_MAX) {
    return `Password must be ${SIGNUP_PASSWORD_MAX} characters or less`;
  }
  if (!/[a-zA-Z]/.test(v)) return 'Password must include at least one letter';
  if (!/[0-9]/.test(v)) return 'Password must include at least one number';
  return null;
}

export function validatePersonName(name, fieldLabel) {
  const v = String(name ?? '').trim();
  if (!v) return `${fieldLabel} is required`;
  if (v.length < 2) return `${fieldLabel} must be at least 2 characters`;
  if (v.length > 80) return `${fieldLabel} must be 80 characters or less`;
  return null;
}

/** Digits only, 10–15 (ServiceProvider schema). */
export function validatePhoneDigits(digits) {
  const d = String(digits ?? '').replace(/\D/g, '');
  if (!d) return 'Phone is required';
  if (d.length < 10 || d.length > 15) {
    return 'Enter a valid phone number (10–15 digits)';
  }
  return null;
}

export function validateCompanyName(name) {
  const v = String(name ?? '').trim();
  if (!v) return 'Company name is required';
  if (v.length < 2) return 'Company name must be at least 2 characters';
  if (v.length > 120) return 'Company name is too long';
  return null;
}

export function validateRequiredTrimmed(value, fieldLabel) {
  const v = String(value ?? '').trim();
  if (!v) return `${fieldLabel} is required`;
  return null;
}
