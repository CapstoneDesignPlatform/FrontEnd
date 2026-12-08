import { clearAuthTokens, getAuthSessionId, getStoredAccessToken, getStoredRefreshToken, persistAuthTokens } from './authTokens';
import { createRefreshCoordinator } from './authRefreshCoordinator';
import { canRefreshRequest } from './authRequestPolicy';

export const authRefresh = createRefreshCoordinator({
  read: () => ({ accessToken: getStoredAccessToken(), refreshToken: getStoredRefreshToken(), sessionId: getAuthSessionId() }),
  async refresh(refreshToken) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST', credentials: 'include', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) throw Object.assign(new Error('로그인 갱신에 실패했습니다.'), { status: response.status });
      const body = await response.json();
      if (body?.success !== true || typeof body.data?.accessToken !== 'string' || !body.data.accessToken
        || typeof body.data?.refreshToken !== 'string' || !body.data.refreshToken) {
        throw new Error('로그인 갱신 응답을 확인할 수 없습니다.');
      }
      return body.data;
    } finally { clearTimeout(timeout); }
  },
  save: tokens => { persistAuthTokens(tokens, true); },
  expire() {
    clearAuthTokens();
    window.location.assign(window.location.pathname.startsWith('/admin') ? '/admin/login' : '/login');
  },
  lock: operation => typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('serviceplatform.auth-refresh', operation) : operation(),
});

/** Body must be replayable (JSON, FormData, Blob); streaming bodies bypass recovery. */
export async function authenticatedFetch(input: string | URL, init: RequestInit = {}, managed = true): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getStoredAccessToken();
  const sessionId = getAuthSessionId();
  const eligible = managed && !!token && canRefreshRequest(String(input), headers)
    && headers.get('Authorization') === `Bearer ${token}` && !(init.body instanceof ReadableStream);
  const response = await fetch(input, init);
  if (response.status !== 401 || !eligible) return response;
  const nextToken = await authRefresh.recover(token!, sessionId);
  init.signal?.throwIfAborted();
  if (!nextToken || !authRefresh.sameSession(sessionId)) return response;
  headers.set('Authorization', `Bearer ${nextToken}`);
  const retry = await fetch(input, { ...init, headers });
  if (retry.status === 401) authRefresh.expire(nextToken, sessionId);
  return retry;
}
