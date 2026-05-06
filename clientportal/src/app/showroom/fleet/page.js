'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { spSession } from '@/lib/spSession';
import { providerFetch, providerUploadForm } from '@/lib/providerApiFetch';
import {
  IoCloudUploadOutline,
  IoImageOutline,
  IoTrashOutline,
  IoCreateOutline,
  IoCloseCircleOutline,
  IoCheckmarkCircleOutline,
  IoTimeOutline,
  IoChevronDownOutline,
} from 'react-icons/io5';

const categories = [
  { value: 'sedan', label: 'Sedan' },
  { value: 'suv', label: 'SUV' },
  { value: 'hatchback', label: 'Hatchback' },
  { value: 'luxury', label: 'Luxury' },
  { value: 'sports', label: 'Sports' },
  { value: 'van', label: 'Van' },
  { value: 'truck', label: 'Truck' },
  { value: 'electric', label: 'Electric' },
];

/** `vehicle-field` in globals.css fixes WebKit autofill / contrast. Border/radius live on FormField shell. */
const FIELD =
  'vehicle-field w-full min-h-[48px] ' +
  'border-0 bg-transparent ' +
  'px-3 py-3 sm:px-4 ' +
  'text-sm font-medium text-black ' +
  'placeholder:text-neutral-700 placeholder:font-normal ' +
  'outline-none focus:ring-0 ' +
  'transition-colors duration-200 ' +
  'disabled:bg-slate-50 disabled:text-black disabled:opacity-75 disabled:cursor-not-allowed ' +
  'appearance-none';

const FORM_LABEL =
  'block text-sm font-semibold text-black tracking-tight';

const FORM_SECTION_TITLE = 'text-xs font-bold uppercase tracking-wider text-black';

function FormField({ id, label, children, className = '' }) {
  return (
    <div
      className={`group/field w-full overflow-hidden rounded-xl border border-gray-300 bg-white shadow-sm transition-all duration-200 hover:border-gray-500 focus-within:border-sky-500 focus-within:ring-4 focus-within:ring-sky-100 ${className}`.trim()}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative min-w-0 w-full">{children}</div>
    </div>
  );
}

function SelectField({ id, label, name, value, onChange, children, className = '' }) {
  return (
    <FormField id={id} label={label} className={className}>
      <div className="relative">
        <select id={id} name={name} value={value} onChange={onChange} className={`${FIELD} pr-11 sm:pr-12`}>
          {children}
        </select>
        <IoChevronDownOutline
          className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-black transition-colors duration-200 group-focus-within/field:text-sky-500"
          aria-hidden
        />
      </div>
    </FormField>
  );
}

const initialForm = {
  make: '',
  model: '',
  year: new Date().getFullYear(),
  registrationNumber: '',
  category: 'sedan',
  transmission: 'automatic',
  fuelType: 'petrol',
  seats: 5,
  color: '',
  mileage: '',
  pricingPerDay: '',
  pricingPerWeek: '',
  pricingPerMonth: '',
  city: '',
  address: '',
  acceptsDriver: true,
  acceptsCashSettlement: false,
};

function mapFuel(v) {
  const m = { Petrol: 'petrol', Diesel: 'diesel', Hybrid: 'hybrid', Electric: 'electric' };
  return m[v] || String(v).toLowerCase();
}

export default function VehicleListingPage() {
  const router = useRouter();
  const [form, setForm] = useState(initialForm);
  const [imageFiles, setImageFiles] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);
  const [myVehicles, setMyVehicles] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [verificationStatus, setVerificationStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const loadFleet = async () => {
    const t = spSession.getToken();
    if (!t) return;
    setListLoading(true);
    try {
      const json = await providerFetch('/service-providers/vehicles?limit=50&isActive=true');
      if (json.unauthorized) return;
      const vehicles = json.data?.vehicles || [];
      setMyVehicles(Array.isArray(vehicles) ? vehicles : []);
    } catch (e) {
      console.error(e);
    } finally {
      setListLoading(false);
    }
  };

  const applyVerificationFromSessionUser = () => {
    const u = spSession.getUser();
    if (!u) return;
    const st = u.verification?.status ?? u.verificationStatus;
    if (st) setVerificationStatus(st);
  };

  const loadProfile = async () => {
    const t = spSession.getToken();
    if (!t) return;
    try {
      const json = await providerFetch('/service-providers/profile');
      if (json.success && json.data) {
        const st = json.data.verification?.status || json.data.verificationStatus;
        if (st) setVerificationStatus(st);
        return;
      }
      applyVerificationFromSessionUser();
    } catch {
      applyVerificationFromSessionUser();
    }
  };

  useEffect(() => {
    if (!spSession.hasSession()) {
      router.replace('/showroom/login');
      return;
    }
    applyVerificationFromSessionUser();
    loadFleet();
    loadProfile();
  }, [router]);

  useEffect(() => {
    const urls = imageFiles.map((f) => (f instanceof File ? URL.createObjectURL(f) : null)).filter(Boolean);
    setImagePreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [imageFiles]);

  const validationErrors = useMemo(() => {
    const errs = {};
    if (!form.make) errs.make = 'Required';
    if (!form.model) errs.model = 'Required';
    if (!form.year) errs.year = 'Required';
    if (!form.registrationNumber) errs.registrationNumber = 'Required';
    if (!form.category) errs.category = 'Required';
    if (!form.color) errs.color = 'Required';
    if (!form.mileage && form.mileage !== 0) errs.mileage = 'Required';
    if (!form.pricingPerDay) errs.pricingPerDay = 'Required';
    if (!form.city) errs.city = 'Required';
    if (!form.address) errs.address = 'Required';
    if (!editingId && !imageFiles.length) errs.images = 'At least one image';
    return errs;
  }, [form, imageFiles, editingId]);

  const isFormValid = useMemo(() => Object.keys(validationErrors).length === 0, [validationErrors]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((p) => ({
      ...p,
      [name]: type === 'checkbox' ? checked : name === 'year' || name === 'seats' ? Number(value) || 0 : value,
    }));
  };

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files || []).slice(0, 10);
    setImageFiles(files);
  };

  const stats = useMemo(() => {
    const pending = myVehicles.filter((v) => v.approvalStatus === 'pending').length;
    const approved = myVehicles.filter((v) => v.approvalStatus === 'approved').length;
    const rejected = myVehicles.filter((v) => v.approvalStatus === 'rejected').length;
    return { pending, approved, rejected };
  }, [myVehicles]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!isFormValid) {
      setError('Please complete all required fields.');
      return;
    }
    setLoading(true);
    try {
      const perDay = Number(form.pricingPerDay);
      const deposit = Math.max(0, Math.round(perDay * 0.25));

      if (editingId) {
        const payload = {
          make: form.make,
          model: form.model,
          year: Number(form.year) || new Date().getFullYear(),
          category: String(form.category).toLowerCase(),
          color: form.color,
          registrationNumber: form.registrationNumber.toUpperCase().trim(),
          acceptsDriver: !!form.acceptsDriver,
          acceptsCashSettlement: !!form.acceptsCashSettlement,
          specifications: {
            transmission: form.transmission,
            fuelType: mapFuel(form.fuelType),
            seatingCapacity: Number(form.seats) || 5,
            mileage: Number(form.mileage) || 0,
          },
          pricing: {
            perDay,
            perWeek: form.pricingPerWeek ? Number(form.pricingPerWeek) : undefined,
            perMonth: form.pricingPerMonth ? Number(form.pricingPerMonth) : undefined,
            currency: 'PKR',
            securityDeposit: deposit,
          },
          location: {
            address: form.address,
            city: form.city,
            country: 'Pakistan',
          },
          condition: {
            currentMileage: Number(form.mileage) || 0,
          },
        };

        const json = await providerFetch(`/service-providers/vehicles/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (json.unauthorized) return;
        if (!json.success) {
          throw new Error(json.message || json.error || 'Failed to update vehicle');
        }
        setSuccess(json.message || 'Vehicle updated and resubmitted for admin approval.');
        toast.success('Vehicle updated');
        setEditingId(null);
        setForm(initialForm);
        setImageFiles([]);
        await loadFleet();
        return;
      }

      const formData = new FormData();
      formData.append('make', form.make);
      formData.append('model', form.model);
      formData.append('year', String(form.year));
      formData.append('category', String(form.category).toLowerCase());
      formData.append('color', form.color);
      formData.append('registrationNumber', form.registrationNumber.toUpperCase().trim());
      formData.append('acceptsDriver', String(!!form.acceptsDriver));
      formData.append('acceptsCashSettlement', String(!!form.acceptsCashSettlement));

      formData.append(
        'specifications',
        JSON.stringify({
          transmission: form.transmission,
          fuelType: mapFuel(form.fuelType),
          seatingCapacity: Number(form.seats) || 5,
          mileage: Number(form.mileage) || 0,
        }),
      );

      formData.append(
        'pricing',
        JSON.stringify({
          perDay,
          perWeek: form.pricingPerWeek ? Number(form.pricingPerWeek) : undefined,
          perMonth: form.pricingPerMonth ? Number(form.pricingPerMonth) : undefined,
          currency: 'PKR',
          securityDeposit: deposit,
        }),
      );

      formData.append(
        'location',
        JSON.stringify({
          address: form.address,
          city: form.city,
          country: 'Pakistan',
        }),
      );

      formData.append(
        'condition',
        JSON.stringify({
          currentMileage: Number(form.mileage) || 0,
        }),
      );

      formData.append(
        'insurance',
        JSON.stringify({
          expiryDate: new Date(Date.now() + 365 * 86400000).toISOString(),
        }),
      );

      imageFiles.forEach((file) => {
        if (file instanceof File) formData.append('images', file);
      });

      const json = await providerUploadForm('/service-providers/vehicles', formData);
      if (json.unauthorized) return;
      if (!json.success) {
        throw new Error(json.message || json.error || 'Failed to add vehicle');
      }
      setSuccess(json.message || 'Vehicle submitted for admin approval.');
      toast.success('Vehicle submitted');
      setForm(initialForm);
      setImageFiles([]);
      await loadFleet();
    } catch (err) {
      setError(err.message || 'Something went wrong');
      toast.error(err.message || 'Failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveFromFleet = async (vehicle) => {
    const id = vehicle?._id;
    if (!id) return;
    const label = `${vehicle.make || ''} ${vehicle.model || ''}`.trim() || vehicle.registrationNumber || 'this vehicle';
    if (
      !window.confirm(
        `Remove ${label} from your fleet? It will be hidden from your active list and the marketplace. This cannot be undone from the portal.`
      )
    ) {
      return;
    }
    setDeletingId(String(id));
    try {
      const json = await providerFetch(`/service-providers/vehicles/${id}`, { method: 'DELETE' });
      if (json.unauthorized) return;
      if (!json.success) {
        toast.error(json.message || 'Could not remove vehicle');
        return;
      }
      toast.success('Vehicle removed from fleet');
      await loadFleet();
    } catch (e) {
      toast.error(e.message || 'Could not remove vehicle');
    } finally {
      setDeletingId(null);
    }
  };

  const startEditVehicle = (v) => {
    if (!v?._id) return;
    setError('');
    setSuccess('');
    setEditingId(String(v._id));
    setForm({
      make: v.make || '',
      model: v.model || '',
      year: v.year || new Date().getFullYear(),
      registrationNumber: v.registrationNumber || '',
      category: (v.category || 'sedan').toString(),
      transmission: v.specifications?.transmission || 'automatic',
      fuelType: v.specifications?.fuelType || 'petrol',
      seats: v.specifications?.seatingCapacity || 5,
      color: v.color || '',
      mileage: v.specifications?.mileage ?? v.condition?.currentMileage ?? '',
      pricingPerDay: v.pricing?.perDay ?? '',
      pricingPerWeek: v.pricing?.perWeek ?? '',
      pricingPerMonth: v.pricing?.perMonth ?? '',
      city: v.location?.city || '',
      address: v.location?.address || '',
      acceptsDriver: v.acceptsDriver ?? true,
      acceptsCashSettlement: v.acceptsCashSettlement === true,
    });
    setImageFiles([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(initialForm);
    setImageFiles([]);
    setError('');
    setSuccess('');
  };

  const statusMeta = {
    pending: { label: 'Pending', className: 'bg-amber-100 text-amber-800 border-amber-200', icon: IoTimeOutline },
    approved: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: IoCheckmarkCircleOutline },
    rejected: { label: 'Rejected', className: 'bg-rose-100 text-rose-800 border-rose-200', icon: IoTimeOutline },
  };

  if (!spSession.hasSession()) return null;

  return (
    <div className="bg-gradient-to-b from-slate-50 via-white to-slate-100">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {verificationStatus && verificationStatus !== 'verified' && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 text-sm">
            Showroom verification status: <strong>{verificationStatus}</strong>. Vehicles can be submitted, but they will
            only appear in the mobile app after your showroom is verified and each vehicle is approved by admin.
          </div>
        )}

        <section className="mb-8 rounded-3xl bg-slate-950 text-white p-8 shadow-2xl overflow-hidden relative">
          <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_top_right,_rgba(56,189,248,0.35),_transparent_30%),radial-gradient(circle_at_bottom_left,_rgba(16,185,129,0.22),_transparent_28%)]" />
          <div className="relative">
            <p className="uppercase tracking-[0.3em] text-sky-300 text-xs font-semibold mb-3">Fleet listing</p>
            <h1 className="text-4xl md:text-5xl font-bold mb-4">{editingId ? 'Edit vehicle' : 'Add a vehicle'}</h1>
            <p className="text-white max-w-2xl">
              {editingId
                ? 'Edits go back to the admin queue for re-approval before they show in the marketplace.'
                : 'Submissions go to the admin queue. Approved listings appear in the marketplace for verified showrooms.'}
            </p>
            <Link href="/showroom/messages" className="inline-block mt-4 text-sky-300 hover:underline text-sm">
              Open customer messages →
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {[
            { label: 'Pending', value: stats.pending, color: 'text-amber-600' },
            { label: 'Approved', value: stats.approved, color: 'text-emerald-600' },
            { label: 'Rejected', value: stats.rejected, color: 'text-rose-600' },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm">
              <p className="text-sm text-black">{card.label}</p>
              <p className={`text-3xl font-bold ${card.color}`}>{card.value}</p>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 gap-8 text-black xl:grid-cols-2">
          <form
            onSubmit={handleSubmit}
            className="vehicle-details-form space-y-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm ring-1 ring-black/[0.04] transition-shadow duration-300 hover:shadow-md sm:p-8 text-[#000000]"
          >
            <header className="space-y-1 border-b border-gray-100 pb-6">
              <h2 className="text-2xl font-bold tracking-tight text-black">Vehicle details</h2>
              <p className="text-sm text-black">
                Clear, high-quality listings get approved faster. All fields marked by the form are required unless noted.
              </p>
            </header>

            {editingId && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 text-sm flex items-center justify-between gap-3">
                <p className="min-w-0">
                  You are editing a vehicle. Saving changes will set it back to <strong>Pending</strong> for admin approval.
                </p>
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                >
                  <IoCloseCircleOutline className="text-base" aria-hidden />
                  Cancel edit
                </button>
              </div>
            )}

            {error && (
              <p
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
                role="alert"
              >
                {error}
              </p>
            )}
            {success && (
              <p
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
                role="status"
              >
                {success}
              </p>
            )}

            <div className="space-y-8">
              <section className="space-y-4" aria-labelledby="veh-basics-heading">
                <h3 id="veh-basics-heading" className={FORM_SECTION_TITLE}>
                  Basics
                </h3>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <FormField id="vehicle-make" label="Make">
                    <input
                      id="vehicle-make"
                      name="make"
                      placeholder="e.g. Toyota"
                      value={form.make}
                      onChange={handleChange}
                      className={FIELD}
                      autoComplete="off"
                    />
                  </FormField>
                  <FormField id="vehicle-model" label="Model">
                    <input
                      id="vehicle-model"
                      name="model"
                      placeholder="e.g. Corolla"
                      value={form.model}
                      onChange={handleChange}
                      className={FIELD}
                      autoComplete="off"
                    />
                  </FormField>
                  <FormField id="vehicle-year" label="Year">
                    <input
                      id="vehicle-year"
                      name="year"
                      type="number"
                      placeholder="Year"
                      value={form.year}
                      onChange={handleChange}
                      className={FIELD}
                      min="1990"
                      max={new Date().getFullYear() + 1}
                    />
                  </FormField>
                  <FormField id="vehicle-registration" label="Registration number">
                    <input
                      id="vehicle-registration"
                      name="registrationNumber"
                      placeholder="Plate or registration #"
                      value={form.registrationNumber}
                      onChange={handleChange}
                      className={FIELD}
                      autoComplete="off"
                    />
                  </FormField>
                </div>
              </section>

              <section className="space-y-4" aria-labelledby="veh-spec-heading">
                <h3 id="veh-spec-heading" className={FORM_SECTION_TITLE}>
                  Specifications
                </h3>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <SelectField
                    id="vehicle-category"
                    label="Category"
                    name="category"
                    value={form.category}
                    onChange={handleChange}
                  >
                    {categories.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </SelectField>
                  <FormField id="vehicle-color" label="Color">
                    <input
                      id="vehicle-color"
                      name="color"
                      placeholder="Exterior color"
                      value={form.color}
                      onChange={handleChange}
                      className={FIELD}
                      autoComplete="off"
                    />
                  </FormField>
                  <SelectField
                    id="vehicle-transmission"
                    label="Transmission"
                    name="transmission"
                    value={form.transmission}
                    onChange={handleChange}
                  >
                    <option value="automatic">Automatic</option>
                    <option value="manual">Manual</option>
                  </SelectField>
                  <SelectField
                    id="vehicle-fuel"
                    label="Fuel type"
                    name="fuelType"
                    value={form.fuelType}
                    onChange={handleChange}
                  >
                    <option value="petrol">Petrol</option>
                    <option value="diesel">Diesel</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="electric">Electric</option>
                  </SelectField>
                  <FormField id="vehicle-seats" label="Seats">
                    <input
                      id="vehicle-seats"
                      name="seats"
                      type="number"
                      placeholder="Number of seats"
                      value={form.seats}
                      onChange={handleChange}
                      className={FIELD}
                      min="1"
                      max="50"
                    />
                  </FormField>
                  <FormField id="vehicle-mileage" label="Mileage (km)">
                    <input
                      id="vehicle-mileage"
                      name="mileage"
                      type="number"
                      placeholder="Current odometer"
                      value={form.mileage}
                      onChange={handleChange}
                      className={FIELD}
                      min="0"
                    />
                  </FormField>
                </div>
              </section>

              <section className="space-y-4" aria-labelledby="veh-pricing-heading">
                <h3 id="veh-pricing-heading" className={FORM_SECTION_TITLE}>
                  Pricing (PKR)
                </h3>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <FormField id="vehicle-price-day" label="Per day">
                    <input
                      id="vehicle-price-day"
                      name="pricingPerDay"
                      type="number"
                      placeholder="Required"
                      value={form.pricingPerDay}
                      onChange={handleChange}
                      className={FIELD}
                      min="0"
                    />
                  </FormField>
                  <FormField id="vehicle-price-week" label="Per week (optional)">
                    <input
                      id="vehicle-price-week"
                      name="pricingPerWeek"
                      type="number"
                      placeholder="Optional"
                      value={form.pricingPerWeek}
                      onChange={handleChange}
                      className={FIELD}
                      min="0"
                    />
                  </FormField>
                  <FormField id="vehicle-price-month" label="Per month (optional)" className="sm:col-span-2">
                    <input
                      id="vehicle-price-month"
                      name="pricingPerMonth"
                      type="number"
                      placeholder="Optional"
                      value={form.pricingPerMonth}
                      onChange={handleChange}
                      className={FIELD}
                      min="0"
                    />
                  </FormField>
                </div>
              </section>

              <section className="space-y-4" aria-labelledby="veh-loc-heading">
                <h3 id="veh-loc-heading" className={FORM_SECTION_TITLE}>
                  Pickup location
                </h3>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <FormField id="vehicle-city" label="City">
                    <input
                      id="vehicle-city"
                      name="city"
                      placeholder="City"
                      value={form.city}
                      onChange={handleChange}
                      className={FIELD}
                      autoComplete="address-level2"
                    />
                  </FormField>
                  <FormField id="vehicle-address" label="Street address" className="sm:col-span-2">
                    <input
                      id="vehicle-address"
                      name="address"
                      placeholder="Full pickup address"
                      value={form.address}
                      onChange={handleChange}
                      className={FIELD}
                      autoComplete="street-address"
                    />
                  </FormField>
                </div>
              </section>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 bg-gray-50/80 px-4 py-3.5 transition-colors duration-200 hover:border-gray-300 hover:bg-gray-50">
              <input
                type="checkbox"
                name="acceptsDriver"
                checked={form.acceptsDriver}
                onChange={handleChange}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-sky-600 focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
              />
              <span className="text-sm font-medium leading-snug text-black">
                Available with chauffeur / driver
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 bg-gray-50/80 px-4 py-3.5 transition-colors duration-200 hover:border-gray-300 hover:bg-gray-50">
              <input
                type="checkbox"
                name="acceptsCashSettlement"
                checked={form.acceptsCashSettlement}
                onChange={handleChange}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-sky-600 focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
              />
              <span className="text-sm font-medium leading-snug text-black">
                Allow cash payment after the ride (renter pays you in person; you confirm receipt in the showroom)
              </span>
            </label>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <IoImageOutline className="h-5 w-5 text-black" aria-hidden />
                <span className={FORM_LABEL}>Photos</span>
                <span className="text-sm font-normal text-black">· up to 10 images</span>
              </div>
              <label className="group/upload relative flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gradient-to-b from-gray-50/80 to-white px-6 py-10 shadow-sm transition-all duration-200 hover:border-sky-400 hover:from-sky-50/40 hover:shadow-md focus-within:border-sky-500 focus-within:ring-4 focus-within:ring-sky-100">
                <IoCloudUploadOutline className="mb-3 h-10 w-10 text-black transition-transform duration-200 group-hover/upload:scale-105 group-hover/upload:text-sky-500" />
                <span className="text-sm font-semibold text-black">Upload vehicle photos</span>
                <span className="mt-1 text-center text-sm text-black">Drag and drop or click to browse</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={handleImageChange}
                />
              </label>
              {validationErrors.images && (
                <p className="text-xs font-medium text-rose-600">{validationErrors.images}</p>
              )}
              <div className="flex flex-wrap gap-3 pt-1">
                {imagePreviews.map((src, i) => (
                  <div
                    key={src}
                    className="relative h-24 w-24 overflow-hidden rounded-xl border border-gray-200 shadow-sm transition hover:shadow-md"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white shadow-md transition hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-400 focus:ring-offset-1"
                      aria-label={`Remove image ${i + 1}`}
                      onClick={() => setImageFiles((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <IoTrashOutline className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-sky-600 py-3.5 text-base font-semibold text-white shadow-sm transition-all duration-200 hover:bg-sky-500 hover:shadow-md focus:outline-none focus:ring-4 focus:ring-sky-200 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-sm active:scale-[0.99]"
            >
              {loading ? 'Submitting…' : editingId ? 'Save changes (re-submit for approval)' : 'Submit for approval'}
            </button>
          </form>

          <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
            <h2 className="text-xl font-bold text-black mb-1">Your fleet</h2>
            <p className="text-sm text-black/70 mb-4">
              Active listings only. Use <strong>Remove</strong> to take a vehicle off your fleet (it won&apos;t show here or in search).
            </p>
            {listLoading ? (
              <p className="text-black text-sm">Loading…</p>
            ) : myVehicles.length === 0 ? (
              <p className="text-black text-sm">No vehicles yet.</p>
            ) : (
              <ul className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {myVehicles.map((v) => {
                  const meta = statusMeta[v.approvalStatus] || statusMeta.pending;
                  const Icon = meta.icon;
                  const vid = String(v._id);
                  return (
                    <li key={vid} className={`rounded-xl border p-3 ${meta.className}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-semibold">
                            <Icon className="text-lg shrink-0" />
                            <span className="truncate">
                              {v.make} {v.model} ({v.year})
                            </span>
                          </div>
                          <p className="text-xs mt-1 opacity-90 capitalize">{v.approvalStatus}</p>
                          {v.registrationNumber && (
                            <p className="text-xs mt-0.5 opacity-80">{v.registrationNumber}</p>
                          )}
                          {v.rejectionReason && <p className="text-xs mt-1 text-rose-800">{v.rejectionReason}</p>}
                        </div>
                        <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEditVehicle(v)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-slate-50"
                          >
                            <IoCreateOutline className="text-base" aria-hidden />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromFleet(v)}
                            disabled={deletingId === vid}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <IoTrashOutline className="text-base" aria-hidden />
                            {deletingId === vid ? '…' : 'Remove'}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </main>

    </div>
  );
}
