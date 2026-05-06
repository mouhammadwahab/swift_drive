'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '../auth.module.css';
import { BrandLogo } from '@/components/BrandLogo';
import {
  validateEmail,
  validateSignupPassword,
  validatePersonName,
  validatePhoneDigits,
} from '@/lib/authValidation';

export default function SignupPage() {
  const router = useRouter();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem('token') || sessionStorage.getItem('authToken');
    if (token) {
      router.replace('/dashboard');
    }
  }, [router]);

  const validate = () => {
    const nextErrors = {};
    const phoneDigits = phone.replace(/\D/g, '');

    const fn = validatePersonName(firstName, 'First name');
    if (fn) nextErrors.firstName = fn;
    const ln = validatePersonName(lastName, 'Last name');
    if (ln) nextErrors.lastName = ln;

    const em = validateEmail(email);
    if (em) nextErrors.email = em;

    const ph = validatePhoneDigits(phoneDigits);
    if (ph) nextErrors.phone = ph;

    const pw = validateSignupPassword(password);
    if (pw) nextErrors.password = pw;

    setFieldErrors(nextErrors);
    return { isValid: Object.keys(nextErrors).length === 0, phoneDigits };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const { isValid, phoneDigits } = validate();
    if (!isValid) return;
    setLoading(true);
    try {
      const resp = await fetch('/api/admin/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          phone: phoneDigits,
          password
        })
      });

      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(json.message || 'Registration failed');
      }

      const accessToken = json.token || json.data?.accessToken;

      if (accessToken) {
        sessionStorage.setItem('token', accessToken);
      }
      router.push('/dashboard');
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.authShell}>
      <section className={styles.formPanel}>
        <div className={styles.card}>
          <div className={styles.brand}>
            <BrandLogo size="auth" priority />
            <div className={styles.brandName}>Admin</div>
          </div>

          <h2 className={styles.headline}>Register admin</h2>

          {error ? <div className={`${styles.alert} ${styles.alertError}`}>{error}</div> : null}

          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.rowTwo}>
              <label className={styles.field}>
                <span className={styles.label}>First name</span>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoComplete="given-name"
                  className={styles.input}
                />
                {fieldErrors.firstName ? <span className={styles.errorText}>{fieldErrors.firstName}</span> : null}
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Last name</span>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  autoComplete="family-name"
                  className={styles.input}
                />
                {fieldErrors.lastName ? <span className={styles.errorText}>{fieldErrors.lastName}</span> : null}
              </label>
            </div>

            <label className={styles.field}>
              <span className={styles.label}>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className={styles.input}
              />
              {fieldErrors.email ? <span className={styles.errorText}>{fieldErrors.email}</span> : null}
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Phone</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                inputMode="tel"
                className={styles.input}
              />
              {fieldErrors.phone ? <span className={styles.errorText}>{fieldErrors.phone}</span> : null}
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Password (8+ chars, letters and numbers)</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                className={styles.input}
              />
              {fieldErrors.password ? <span className={styles.errorText}>{fieldErrors.password}</span> : null}
            </label>

            <button type="submit" disabled={loading} className={styles.submitButton}>
              {loading ? 'Creating...' : 'Create admin account'}
            </button>
          </form>

          <div className={styles.footerRow}>
            <button type="button" className={styles.linkButton} onClick={() => router.push('/auth/login')}>
              Sign in
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
