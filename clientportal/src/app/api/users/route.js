/**
 * API Route: User Protected Endpoints
 * GET /api/users/me - Get current user
 * PUT /api/users/profile - Update profile
 * PUT /api/users/driver-license - Update driver license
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
 * GET /api/users/me
 */
export async function GET(request) {
  const token = getToken(request);

  if (!token) {
    return NextResponse.json(
      { success: false, message: 'Unauthorized' },
      { status: 401 }
    );
  }

  const { status, data } = await forwardRequest('GET', '/users/me', null, token);
  return NextResponse.json(data, { status });
}

/**
 * PUT /api/users/profile
 */
export async function PUT(request) {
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
      'PUT',
      '/users/profile',
      body,
      token
    );

    return NextResponse.json(data, { status });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: 'Failed to update profile' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/users/driver-license
 */
export async function PATCH(request) {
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
      'PUT',
      '/users/driver-license',
      body,
      token
    );

    return NextResponse.json(data, { status });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: 'Failed to update driver license' },
      { status: 500 }
    );
  }
}
