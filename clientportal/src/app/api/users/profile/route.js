/**
 * API Route: Proxy Auth Endpoints
 * Forwards authentication requests to backend
 */

import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_API_URL || 'http://localhost:6000/api';

async function forwardRequest(method, endpoint, body, token) {
  const url = `${BACKEND_URL}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const options = {
    method,
    headers,
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(url, options);
    const data = await response.json();

    return {
      status: response.status,
      data,
    };
  } catch (error) {
    console.error('Backend request error:', error);
    return {
      status: 500,
      data: {
        success: false,
        message: 'Backend connection error',
      },
    };
  }
}

/**
 * Customer profile creation uses POST /api/users/auth/register (Firebase + Mongo).
 * This legacy POST entrypoint is removed to avoid calling a non-existent backend route.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      message:
        'Use POST /api/users/auth/register with firebaseUid and full renter profile.',
    },
    { status: 410 }
  );
}
