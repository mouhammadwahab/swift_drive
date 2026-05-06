import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_API_URL || 'http://localhost:6000/api';

export async function POST(request) {
  try {
    const body = await request.json();
    const response = await fetch(`${BACKEND_URL}/users/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({
      success: false,
      message: 'Invalid response from backend',
    }));
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('auth/register proxy error:', error);
    return NextResponse.json(
      { success: false, message: 'Registration proxy failed' },
      { status: 500 }
    );
  }
}
