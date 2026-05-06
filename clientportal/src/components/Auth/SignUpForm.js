/**
 * Sign Up Form — renter profile for Mongo + Firebase (web). License added later in app/profile.
 */

'use client';

import { useState } from 'react';
import { FormInput } from '@/components/Form/FormInputs';
import { Button } from '@/components/Button';
import {
  validateEmail,
  validatePersonName,
  validateSignupPassword,
  validatePhoneDigits,
} from '@/lib/authValidation';

export default function SignUpForm({ onSubmit, loading = false }) {
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    dateOfBirth: '',
    street: '',
    city: '',
    state: '',
    country: '',
    zipCode: '',
  });

  const [errors, setErrors] = useState({});

  /** Mirrors backend User.isReasonableAdultDob (18–100 years). */
  const isReasonableAdultDob = (isoDateStr) => {
    if (!isoDateStr) return false;
    const dt = new Date(isoDateStr);
    if (Number.isNaN(dt.getTime())) return false;
    const ageMs = Date.now() - dt.getTime();
    const years = ageMs / (365.25 * 24 * 60 * 60 * 1000);
    return years >= 18 && years <= 100;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = () => {
    const newErrors = {};
    const digits = String(formData.phone || '').replace(/\D/g, '');

    const fn = validatePersonName(formData.firstName, 'First name');
    if (fn) newErrors.firstName = fn;
    const ln = validatePersonName(formData.lastName, 'Last name');
    if (ln) newErrors.lastName = ln;

    const em = validateEmail(formData.email);
    if (em) newErrors.email = em;

    const pw = validateSignupPassword(formData.password);
    if (pw) newErrors.password = pw;

    const ph = validatePhoneDigits(digits);
    if (ph) newErrors.phone = ph;

    if (!formData.dateOfBirth) {
      newErrors.dateOfBirth = 'Date of birth is required';
    } else if (!isReasonableAdultDob(formData.dateOfBirth)) {
      newErrors.dateOfBirth =
        'You must be between 18 and 100 years old (matches account requirements)';
    }
    if (!formData.street?.trim()) {
      newErrors.street = 'Street address is required';
    } else if (formData.street.trim().length < 3) {
      newErrors.street = 'Enter a full street address';
    }
    if (!formData.city?.trim()) {
      newErrors.city = 'City is required';
    }
    if (!formData.country?.trim()) {
      newErrors.country = 'Country is required';
    }
    const zipTrim = formData.zipCode?.trim();
    if (zipTrim) {
      if (zipTrim.length < 3) newErrors.zipCode = 'ZIP/postal looks too short';
      else if (zipTrim.length > 16) newErrors.zipCode = 'ZIP/postal is too long';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const digits = String(formData.phone || '').replace(/\D/g, '');

    onSubmit({
      email: formData.email.trim(),
      password: formData.password,
      firstName: formData.firstName.trim(),
      lastName: formData.lastName.trim(),
      phone: digits,
      dateOfBirth: formData.dateOfBirth,
      address: {
        street: formData.street.trim(),
        city: formData.city.trim(),
        state: formData.state?.trim() || undefined,
        country: formData.country.trim(),
        zipCode: formData.zipCode?.trim() || undefined,
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
      <div className="grid grid-cols-2 gap-3">
        <FormInput
          label="First Name"
          name="firstName"
          value={formData.firstName}
          onChange={handleChange}
          placeholder="John"
          error={errors.firstName}
          required
        />
        <FormInput
          label="Last Name"
          name="lastName"
          value={formData.lastName}
          onChange={handleChange}
          placeholder="Doe"
          error={errors.lastName}
          required
        />
      </div>

      <FormInput
        label="Email"
        name="email"
        type="email"
        value={formData.email}
        onChange={handleChange}
        placeholder="you@example.com"
        error={errors.email}
        required
      />

      <FormInput
        label="Password"
        name="password"
        type="password"
        value={formData.password}
        onChange={handleChange}
        placeholder="8+ characters, letters and numbers"
        error={errors.password}
        required
      />

      <FormInput
        label="Phone (digits; include country code if needed)"
        name="phone"
        type="tel"
        value={formData.phone}
        onChange={handleChange}
        placeholder="923001234567"
        error={errors.phone}
        required
      />

      <FormInput
        label="Date of Birth"
        name="dateOfBirth"
        type="date"
        value={formData.dateOfBirth}
        onChange={handleChange}
        error={errors.dateOfBirth}
        required
      />

      <FormInput
        label="Street address"
        name="street"
        value={formData.street}
        onChange={handleChange}
        placeholder="123 Main St"
        error={errors.street}
        required
      />

      <div className="grid grid-cols-2 gap-3">
        <FormInput
          label="City"
          name="city"
          value={formData.city}
          onChange={handleChange}
          placeholder="Karachi"
          error={errors.city}
          required
        />
        <FormInput
          label="State / province"
          name="state"
          value={formData.state}
          onChange={handleChange}
          placeholder="Optional"
          error={errors.state}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <FormInput
          label="Country"
          name="country"
          value={formData.country}
          onChange={handleChange}
          placeholder="Pakistan"
          error={errors.country}
          required
        />
        <FormInput
          label="ZIP / postal"
          name="zipCode"
          value={formData.zipCode}
          onChange={handleChange}
          placeholder="Optional"
          error={errors.zipCode}
        />
      </div>

      <Button variant="primary" type="submit" loading={loading} className="w-full">
        Create Account
      </Button>
    </form>
  );
}
