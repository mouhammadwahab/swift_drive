/**
 * API Route: Clear Session Cookies
 * POST /api/auth/clear-session
 * 
 * Clears authentication cookies on logout
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export async function POST(request) {
  try {
    const cookieStore = cookies();

    // Clear cookies
    cookieStore.delete('authToken');
    cookieStore.delete('user');

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error clearing session:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to clear session' },
      { status: 500 }
    );
  }
}
