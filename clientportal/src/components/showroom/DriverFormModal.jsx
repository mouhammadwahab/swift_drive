'use client';

import { useEffect, useRef, useState } from 'react';
import {
  IoCloseCircle,
  IoCloudUploadOutline,
  IoPersonCircleOutline,
} from 'react-icons/io5';
import toast from 'react-hot-toast';

import { providerFetch, providerUploadForm } from '@/lib/providerApiFetch';

const STATUS_OPTIONS = [
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
];

const LANGUAGE_PRESETS = ['Urdu', 'English', 'Punjabi', 'Sindhi', 'Pashto', 'Saraiki'];

function emptyDraft() {
  return {
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    licenseNumber: '',
    licenseExpiry: '',
    bio: '',
    experienceYears: '',
    dailyRate: '',
    languages: [],
    status: 'active',
  };
}

function toFormFields(driver) {
  if (!driver) return emptyDraft();
  return {
    firstName: driver.firstName || '',
    lastName: driver.lastName || '',
    phone: driver.phone || '',
    email: driver.email || '',
    licenseNumber: driver.licenseNumber || '',
    licenseExpiry: driver.licenseExpiry
      ? new Date(driver.licenseExpiry).toISOString().slice(0, 10)
      : '',
    bio: driver.bio || '',
    experienceYears:
      driver.experienceYears == null ? '' : String(driver.experienceYears),
    dailyRate: driver.dailyRate == null ? '' : String(driver.dailyRate),
    languages: Array.isArray(driver.languages) ? [...driver.languages] : [],
    status: driver.status === 'inactive' ? 'inactive' : 'active',
  };
}

/**
 * Modal for creating or editing a driver. Uses multipart/form-data so we can
 * carry the optional photo in the same request as the rest of the fields.
 *
 * The parent should mount/unmount this modal (via conditional rendering) so
 * each open starts with fresh state — that lets us avoid effect-based state
 * resets and keeps us compatible with strict React-compiler purity rules.
 *
 * @param {object} props
 * @param {object|null} props.driver - existing driver to edit, or null to create
 * @param {() => void} props.onClose
 * @param {(driver: object) => void} props.onSaved
 */
export function DriverFormModal({ driver, onClose, onSaved }) {
  const isEdit = !!driver;
  const [draft, setDraft] = useState(() => toFormFields(driver));
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef(null);
  const photoPreviewRef = useRef(null);

  useEffect(() => {
    return () => {
      if (photoPreviewRef.current) {
        URL.revokeObjectURL(photoPreviewRef.current);
        photoPreviewRef.current = null;
      }
    };
  }, []);

  const fallbackPhoto = photoPreview || driver?.photo?.url || null;

  const update = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  const toggleLanguage = (lang) => {
    setDraft((d) => {
      const exists = d.languages.includes(lang);
      return {
        ...d,
        languages: exists
          ? d.languages.filter((l) => l !== lang)
          : [...d.languages, lang],
      };
    });
  };

  const onPhotoSelected = (file) => {
    if (!file) return;
    if (!/image\//.test(file.type)) {
      toast.error('Please choose an image file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Photo must be 5 MB or smaller');
      return;
    }
    if (photoPreviewRef.current) {
      URL.revokeObjectURL(photoPreviewRef.current);
    }
    const url = URL.createObjectURL(file);
    photoPreviewRef.current = url;
    setPhotoFile(file);
    setPhotoPreview(url);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    if (!draft.firstName.trim()) return toast.error('First name is required');
    if (!draft.phone.trim()) return toast.error('Phone is required');
    if (!draft.licenseNumber.trim()) return toast.error('License number is required');

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('firstName', draft.firstName.trim());
      if (draft.lastName.trim()) fd.append('lastName', draft.lastName.trim());
      fd.append('phone', draft.phone.trim());
      if (draft.email.trim()) fd.append('email', draft.email.trim());
      fd.append('licenseNumber', draft.licenseNumber.trim());
      if (draft.licenseExpiry) fd.append('licenseExpiry', draft.licenseExpiry);
      if (draft.bio.trim()) fd.append('bio', draft.bio.trim());
      if (draft.experienceYears !== '') fd.append('experienceYears', draft.experienceYears);
      if (draft.dailyRate !== '') fd.append('dailyRate', draft.dailyRate);
      draft.languages.forEach((l) => fd.append('languages', l));
      fd.append('status', draft.status);
      if (photoFile) fd.append('photo', photoFile);

      let res;
      if (isEdit) {
        res = await providerUploadForm(`/service-providers/drivers/${driver._id}`, fd, {
          method: 'PUT',
        });
      } else {
        res = await providerUploadForm('/service-providers/drivers', fd);
      }

      if (!res?.success) {
        toast.error(res?.message || (isEdit ? 'Update failed' : 'Create failed'));
        return;
      }
      toast.success(isEdit ? 'Driver updated' : 'Driver added');
      onSaved?.(res.data?.driver);
      onClose?.();
    } catch (err) {
      toast.error(err?.message || 'Could not save driver');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-2 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[95vh] overflow-y-auto">
        <header className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isEdit ? 'Edit driver' : 'Add driver'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEdit
                ? 'Update profile details, photo, or status.'
                : 'New drivers appear in the customer app the moment they\u2019re saved.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <IoCloseCircle size={26} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="px-5 sm:px-6 py-5 space-y-5">
          <div className="flex items-center gap-4">
            <div className="h-20 w-20 rounded-2xl bg-slate-100 ring-1 ring-slate-200 overflow-hidden flex items-center justify-center text-slate-400">
              {fallbackPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fallbackPhoto} alt="Driver" className="h-full w-full object-cover" />
              ) : (
                <IoPersonCircleOutline size={56} />
              )}
            </div>
            <div className="flex-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => onPhotoSelected(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <IoCloudUploadOutline size={18} />
                {photoFile || driver?.photo?.url ? 'Replace photo' : 'Upload photo'}
              </button>
              <p className="mt-1 text-xs text-slate-500">JPG, PNG or WebP up to 5 MB.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="First name" required>
              <input
                value={draft.firstName}
                onChange={(e) => update('firstName', e.target.value)}
                className="form-input"
                maxLength={80}
              />
            </Field>
            <Field label="Last name">
              <input
                value={draft.lastName}
                onChange={(e) => update('lastName', e.target.value)}
                className="form-input"
                maxLength={80}
              />
            </Field>
            <Field label="Phone" required>
              <input
                value={draft.phone}
                onChange={(e) => update('phone', e.target.value)}
                className="form-input"
                inputMode="tel"
                maxLength={32}
              />
            </Field>
            <Field label="Email">
              <input
                value={draft.email}
                onChange={(e) => update('email', e.target.value)}
                className="form-input"
                type="email"
                maxLength={120}
              />
            </Field>
            <Field label="License number" required>
              <input
                value={draft.licenseNumber}
                onChange={(e) => update('licenseNumber', e.target.value)}
                className="form-input"
                maxLength={64}
              />
            </Field>
            <Field label="License expiry">
              <input
                value={draft.licenseExpiry}
                onChange={(e) => update('licenseExpiry', e.target.value)}
                className="form-input"
                type="date"
              />
            </Field>
            <Field label="Experience (years)">
              <input
                value={draft.experienceYears}
                onChange={(e) => update('experienceYears', e.target.value.replace(/[^0-9]/g, ''))}
                className="form-input"
                inputMode="numeric"
                maxLength={2}
              />
            </Field>
            <Field label="Daily rate (PKR)">
              <input
                value={draft.dailyRate}
                onChange={(e) => update('dailyRate', e.target.value.replace(/[^0-9]/g, ''))}
                className="form-input"
                inputMode="numeric"
                placeholder="optional"
              />
            </Field>
          </div>

          <Field label="Languages">
            <div className="flex flex-wrap gap-2">
              {LANGUAGE_PRESETS.map((lang) => {
                const selected = draft.languages.includes(lang);
                return (
                  <button
                    type="button"
                    key={lang}
                    onClick={() => toggleLanguage(lang)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold ring-1 transition ${
                      selected
                        ? 'bg-sky-600 text-white ring-sky-600'
                        : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Bio">
            <textarea
              value={draft.bio}
              onChange={(e) => update('bio', e.target.value)}
              className="form-input min-h-[80px]"
              maxLength={500}
              placeholder="A short summary customers will see"
            />
            <p className="text-xs text-slate-400 mt-1">{draft.bio.length}/500</p>
          </Field>

          <Field label="Status">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {STATUS_OPTIONS.map((opt) => {
                const selected = draft.status === opt.id;
                return (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => update('status', opt.id)}
                    className={`px-3 py-1.5 rounded-lg ${
                      selected
                        ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-60"
            >
              {submitting ? (isEdit ? 'Saving\u2026' : 'Adding\u2026') : isEdit ? 'Save changes' : 'Add driver'}
            </button>
          </div>
        </form>
      </div>

      <style jsx>{`
        :global(.form-input) {
          width: 100%;
          padding: 0.55rem 0.85rem;
          border: 1px solid rgb(226 232 240);
          border-radius: 0.65rem;
          font-size: 0.875rem;
          background: white;
          color: rgb(15 23 42);
          outline: none;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        :global(.form-input:focus) {
          border-color: rgb(14 165 233);
          box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.15);
        }
      `}</style>
    </div>
  );
}

function Field({ label, required, children }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
        {required ? <span className="text-rose-500 ml-0.5">*</span> : null}
      </span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

/**
 * Convenience helper to delete a driver from the modal trigger.
 */
export async function deleteDriverWithConfirm(driverId) {
  if (!driverId) return false;
  const ok = typeof window === 'undefined' ? true : window.confirm('Archive this driver?');
  if (!ok) return false;
  const res = await providerFetch(`/service-providers/drivers/${driverId}`, {
    method: 'DELETE',
  });
  if (!res?.success) {
    toast.error(res?.message || 'Could not archive driver');
    return false;
  }
  toast.success('Driver archived');
  return true;
}

export default DriverFormModal;
