import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE } from '../../lib/auth';

// Used when an account was removed while its owner was still signed in: clear the cookie and go to the login window.
export async function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL('/login', req.url));
  res.cookies.delete(AUTH_COOKIE);
  return res;
}
