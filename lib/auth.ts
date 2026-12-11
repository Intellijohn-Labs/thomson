// Simple shared-password gate. The cookie holds a SHA-256 of the password (never the password itself).
// Uses Web Crypto so it works in both the Edge middleware and Node server actions.
export const AUTH_COOKIE = 'thomson_auth';

export async function authToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`thomson-auth-v1:${password}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Length-independent comparison (no early exit). */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
