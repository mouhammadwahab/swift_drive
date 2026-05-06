/**
 * API Route: Inspections
 * POST /api/inspections/[id]/pre-rental
 * POST /api/inspections/[id]/post-rental
 */

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const BACKEND_URL = process.env.BACKEND_API_URL || 'http://localhost:6000/api';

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

async function forwardFormDataRequest(method, endpoint, formData, token) {
  const url = `${BACKEND_URL}${endpoint}`;
  const headers = {};

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: formData,
    });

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
 * POST /api/inspections/[id]/pre-rental
 */
export async function POST(request, { params }) {
  const token = getToken(request);

  if (!token) {
    return NextResponse.json(
      { success: false, message: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const bookingId = params.id;
    const inspectionType = params.type; // 'pre-rental' or 'post-rental'

    const formData = await request.formData();
    const endpoint = `/damage/${inspectionType}/${bookingId}`;

    const { status, data } = await forwardFormDataRequest(
      'POST',
      endpoint,
      formData,
      token
    );

    return NextResponse.json(data, { status });
  } catch (error) {
    console.error('Error processing inspection:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to process inspection' },
      { status: 500 }
    );
  }
}
