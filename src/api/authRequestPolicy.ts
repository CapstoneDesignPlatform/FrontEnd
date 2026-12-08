export function isPublicAuthRequest(url = '') {
  return /(?:^|\/)(?:auth\/(?:kakao\/)?(?:login|signup|refresh|logout|phone\/[^/?#]+)|admin\/login(?:\/otp)?)(?:[?#]|$)/.test(url);
}

export function shouldExpireSession(url: string, sentAuthorization: unknown, currentToken: string | null | undefined) {
  return !isPublicAuthRequest(url) && !!currentToken && sentAuthorization === `Bearer ${currentToken}`;
}

export function getRoleNextPath(path: string | null, role: 'client' | 'expert') {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  const pathname = path.split(/[?#]/)[0];
  const forbidden = role === 'client' ? '/expert' : '/client';
  if (pathname === forbidden || pathname.startsWith(`${forbidden}/`) || /^\/admin(?:\/|$)/.test(pathname)) return null;
  return path;
}

export function canRefreshRequest(url: string, headers: { has(name: string): boolean }) {
  return !isPublicAuthRequest(url) && !headers.has('X-Phone-Token') && !/(?:^|\/)guest(?:\/|[?#]|$)/.test(url);
}
