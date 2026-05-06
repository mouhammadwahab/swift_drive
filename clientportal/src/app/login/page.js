/**
 * Login Page
 * Refactored with separate components
 */

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { Alert } from '@/components/Alert';
import { Button } from '@/components/Button';
import { FormInput } from '@/components/Form/FormInputs';
import LoginForm from '@/components/Auth/LoginForm';
import SignUpForm from '@/components/Auth/SignUpForm';
import { BrandLogo } from '@/components/BrandLogo';

export default function LoginPage() {
  const router = useRouter();
  const { loginUser, registerCustomer, loading, error } = useAuthStore();
  const [isSignUp, setIsSignUp] = useState(false);
  const [alert, setAlert] = useState(null);

  const handleLoginSubmit = async (credentials) => {
    try {
      // For email/password login, don't need Firebase UID
      const result = await loginUser(null, credentials);

      if (result.success) {
        setAlert({ type: 'success', message: 'Login successful!' });
        setTimeout(() => router.push('/dashboard'), 1500);
      } else {
        setAlert({ type: 'error', message: result.error || 'Login failed' });
      }
    } catch (error) {
      setAlert({ type: 'error', message: 'An error occurred' });
    }
  };

  const handleSignUpSubmit = async (userData) => {
    try {
      const result = await registerCustomer(userData);

      if (result.success) {
        setAlert({ type: 'success', message: 'Account created successfully!' });
        setTimeout(() => router.push('/dashboard'), 1500);
      } else {
        setAlert({ type: 'error', message: result.error || 'Sign up failed' });
      }
    } catch (err) {
      setAlert({
        type: 'error',
        message: err instanceof Error ? err.message : 'An error occurred',
      });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200/80 p-8">
        <div className="flex flex-col items-center mb-8">
          <BrandLogo size="auth" priority className="mb-4" />
          <p className="text-slate-600 text-sm font-medium">
            {isSignUp ? 'Create your account' : 'Sign in to continue'}
          </p>
        </div>

        {/* Alert Messages */}
        {alert && (
          <Alert
            type={alert.type}
            message={alert.message}
            onClose={() => setAlert(null)}
            autoClose={true}
            duration={3000}
          />
        )}

        {error && (
          <Alert
            type="error"
            message={error}
            onClose={() => setAlert(null)}
            autoClose={true}
            duration={3000}
          />
        )}

        {/* Form */}
        {isSignUp ? (
          <SignUpForm onSubmit={handleSignUpSubmit} loading={loading} />
        ) : (
          <LoginForm onSubmit={handleLoginSubmit} loading={loading} />
        )}

        {/* Toggle Form Mode */}
        <div className="mt-6 text-center">
          <p className="text-gray-600">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}
            <button
              onClick={() => setIsSignUp(!isSignUp)}
              className="ml-2 text-blue-600 font-semibold hover:underline"
            >
              {isSignUp ? 'Login' : 'Sign Up'}
            </button>
          </p>
          <p className="mt-3 text-sm text-gray-500">
            Car rental / showroom?{' '}
            <a href="/showroom/login" className="text-blue-600 font-semibold hover:underline">
              Showroom portal
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
