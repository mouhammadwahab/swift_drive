'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '../auth.module.css';
import { BrandLogo } from '@/components/BrandLogo';
import { validateEmail, validateLoginPassword } from '@/lib/authValidation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const next = {};
    const em = validateEmail(email);
    if (em) next.email = em;
    const pw = validateLoginPassword(password);
    if (pw) next.password = pw;
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    try {
      const resp = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password })
      });

      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(json.message || 'Login failed');
      }

      const accessToken = json.token || json.data?.accessToken;

      if (!accessToken) {
        throw new Error('Login succeeded but no access token was returned');
      }

      sessionStorage.setItem('token', accessToken);
      sessionStorage.setItem('authToken', accessToken);
      router.push('/dashboard');
    } catch (err) {
      setError(err.message || 'Login failed');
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

          <h2 className={styles.headline}>Sign in</h2>

          {error ? <div className={`${styles.alert} ${styles.alertError}`}>{error}</div> : null}

          <form onSubmit={handleSubmit} className={styles.form}>
            <label className={styles.field}>
              <span className={styles.label}>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((f) => ({ ...f, email: '' }));
                }}
                autoComplete="email"
                className={styles.input}
              />
              {fieldErrors.email ? (
                <span className={styles.errorText}>{fieldErrors.email}</span>
              ) : null}
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: '' }));
                }}
                autoComplete="current-password"
                className={styles.input}
              />
              {fieldErrors.password ? (
                <span className={styles.errorText}>{fieldErrors.password}</span>
              ) : null}
            </label>

            <button type="submit" disabled={loading} className={styles.submitButton}>
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div className={styles.footerRow}>
            <button type="button" className={styles.linkButton} onClick={() => router.push('/auth/signup')}>
              Register first admin
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
