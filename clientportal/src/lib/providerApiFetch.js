/**
 * Service provider (showroom) API — uses spSession token only.
 * On 401 clears showroom session and redirects to /showroom/login (never touches customer auth).
 */

import { spSession } from '@/lib/spSession';

const API_PREFIX = '/api';

function buildUrl(path) {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${API_PREFIX}${p}`;
}

async function parseBody(res) {
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    return res.json().catch(() => ({}));
  }
  const text = await res.text();
  return text;
}

/**
 * @param {string} path - e.g. `/service-providers/stats` (no /api prefix)
 * @param {RequestInit} [options]
 */
export async function providerFetch(path, options = {}) {
  const token =
    typeof window !== 'undefined' ? spSession.getToken() : null;

  const headers = { ...(options.headers || {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options.body != null && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const res = await fetch(buildUrl(path), {
    ...options,
    cache: options.cache ?? 'no-store',
    headers,
  });

  if (res.status === 401 && typeof window !== 'undefined') {
    spSession.clearSession();
    window.location.href = '/showroom/login';
    return {
      success: false,
      unauthorized: true,
      message: 'Unauthorized',
      status: 401,
    };
  }

  const data = await parseBody(res);

  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null && data.message
        ? data.message
        : `HTTP ${res.status}`;
    return {
      success: false,
      message,
      status: res.status,
      data: typeof data === 'object' ? data : undefined,
    };
  }

  if (typeof data === 'object' && data !== null && 'success' in data) {
    return data;
  }

  return { success: true, data };
}

/**
 * multipart/form-data upload (e.g. damage inspections, driver photos).
 * Defaults to POST; pass `{ method: 'PUT' }` for updates.
 */
export async function providerUploadForm(path, formData, options = {}) {
  return providerFetch(path, {
    method: options.method || 'POST',
    body: formData,
  });
}

/** Opens PDF/binary in a new tab (e.g. damage report). Bearer uses showroom token only. */
export async function providerOpenPdf(path) {
  if (typeof window === 'undefined') return;
  const token = spSession.getToken();
  if (!token) return;
  const res = await fetch(buildUrl(path), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/pdf',
    },
    cache: 'no-store',
  });
  if (res.status === 401) {
    spSession.clearSession();
    window.location.href = '/showroom/login';
    return;
  }
  if (!res.ok) return;
  const blob = await res.blob();
  const u = URL.createObjectURL(blob);
  window.open(u, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(u), 120_000);
}

/** Downloads PDF with Bearer auth (triggers browser save dialog). */
export async function providerDownloadPdf(path, filename = 'report.pdf') {
  if (typeof window === 'undefined') return;
  const token = spSession.getToken();
  if (!token) return;
  const res = await fetch(buildUrl(path), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/pdf',
    },
    cache: 'no-store',
  });
  if (res.status === 401) {
    spSession.clearSession();
    window.location.href = '/showroom/login';
    return;
  }
  if (!res.ok) {
    throw new Error(typeof res.status === 'number' ? `HTTP ${res.status}` : 'Download failed');
  }
  const blob = await res.blob();
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 120_000);
}
