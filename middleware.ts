import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE, authToken, safeEqual } from './lib/auth';

// Every page and API needs the APP_PASSWORD login, except the login page itself.
// AUTH_DISABLED=true: no login at all (only for a site that holds dummy data).
// No APP_PASSWORD set: open while developing locally, but CLOSED (503) in production so a deployment can never be left unprotected.
async function guard(req: NextRequest) {
  // The Tally connector utility calls these with TALLY_API_KEY (checked inside the routes), so the web login must never redirect them.
  const path = req.nextUrl.pathname;
  if (path.startsWith('/api/tally/pull/') || path === '/api/tally/ack') return NextResponse.next();
  // Temporary switch: AUTH_DISABLED=true turns the login off (the login code stays). Remove it to turn the login back on.
  if (process.env.AUTH_DISABLED === 'true') return NextResponse.next();
  const password = process.env.APP_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV === 'production')
      return new NextResponse('APP_PASSWORD is not set. Add it in the hosting settings (environment variables) and redeploy.', { status: 503 });
    return NextResponse.next();
  }
  const { pathname, search } = req.nextUrl;
  const cookie = req.cookies.get(AUTH_COOKIE)?.value ?? '';
  const ok = cookie !== '' && safeEqual(cookie, await authToken(password));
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
