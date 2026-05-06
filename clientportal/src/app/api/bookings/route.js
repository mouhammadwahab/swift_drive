/**
 * API Route: Bookings
 * GET /api/bookings - Get user bookings
 * POST /api/bookings - Create booking
 */

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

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

function getToken(request) {
  const cookieStore = cookies();
  let token = cookieStore.get('authToken')?.value;

  if (!token) {
    const authHeader = request.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
  }

  return token;
}

/**
 * GET /api/bookings
 */
export async function GET(request) {
  const token = getToken(request);

  if (!token) {
    return NextResponse.json(
      { success: false, message: 'Unauthorized' },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const queryString = searchParams.toString();
  const endpoint = queryString ? `/bookings?${queryString}` : '/bookings';

  const { status, data } = await forwardRequest('GET', endpoint, null, token);
  return NextResponse.json(data, { status });
}

/**
 * POST /api/bookings
 */
export async function POST(request) {
  const token = getToken(request);

  if (!token) {
    return NextResponse.json(
      { success: false, message: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const { status, data } = await forwardRequest(
      'POST',
      '/bookings',
      body,
      token
    );

    return NextResponse.json(data, { status });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: 'Failed to create booking' },
      { status: 500 }
    );
  }
}
