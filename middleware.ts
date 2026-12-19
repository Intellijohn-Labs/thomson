import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE, loginBypassed, verifySession } from './lib/auth';

// Every page, API route and server action needs the login (a signed session cookie), except the login page itself.
// AUTH_DISABLED is NOT honoured any more: the login is always on. (DEV_NO_LOGIN=1 works only off Vercel, for local development.)
async function guard(req: NextRequest) {
  // The Tally connector utility calls these with TALLY_API_KEY (checked inside the routes), so the web login must never redirect them: /api/tally/pull/sales, /receipts and /purchases, and /api/tally/ack.
  const path = req.nextUrl.pathname;
  if (path.startsWith('/api/tally/pull/') || path === '/api/tally/ack') return NextResponse.next();
  if (loginBypassed()) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  const ok = !!(await verifySession(req.cookies.get(AUTH_COOKIE)?.value));
  if (pathname === '/login') return ok ? NextResponse.redirect(new URL('/billing', req.url)) : NextResponse.next();
  if (ok) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ ok: false, error: 'Not logged in' }, { status: 401 });
  const url = new URL('/login', req.url);
  if (pathname !== '/') url.searchParams.set('next', pathname + search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };

// Same login rules as above; for requests that pass, also tag them with an id and the route so lib/db.ts can print one timing line per request (see PERF lines).
export async function middleware(req: NextRequest) {
  const res = await guard(req);
  if (res.headers.get('x-middleware-next') !== '1') return res;
  const h = new Headers(req.headers);
  h.set('x-rid', crypto.randomUUID());
  h.set('x-route', req.nextUrl.pathname);
  return NextResponse.next({ request: { headers: h } });
}
