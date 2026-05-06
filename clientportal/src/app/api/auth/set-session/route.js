/**
 * API Route: Set Session Cookies
 * POST /api/auth/set-session
 * 
 * Sets authentication cookies on the server side
 * Receives token and user from client
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export async function POST(request) {
  try {
    const { token, user } = await request.json();

    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Token required' },
        { status: 400 }
      );
    }

    const cookieStore = cookies();

    // Set secure HTTP-only cookie
    cookieStore.set('authToken', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    // Set user info cookie (not HTTP-only, accessible from JS)
    if (user) {
      cookieStore.set('user', JSON.stringify(user), {
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error setting session:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to set session' },
      { status: 500 }
    );
  }
}
