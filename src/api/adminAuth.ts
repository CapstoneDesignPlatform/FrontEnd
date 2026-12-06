export class AdminAuthError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.status = status; }
}
async function readResponse(response: Response) {
  if (!response.ok) {
    if (response.status >= 500) throw new AdminAuthError('서버 오류로 로그인 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.', response.status);
    if (response.status === 429) throw new AdminAuthError('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.', 429);
    if (response.status === 403) throw new AdminAuthError('관리자 권한이 필요합니다.', 403);
    throw new AdminAuthError('로그인 정보를 확인할 수 없습니다. 이메일과 비밀번호 또는 로그인 상태를 확인해 주세요.', response.status);
  }
  let body;
  try { body = await response.json(); } catch { throw new AdminAuthError('서버 로그인 응답을 확인할 수 없습니다.'); }
  if (body?.success !== true || !body.data) throw new AdminAuthError('서버 로그인 응답을 확인할 수 없습니다.');
  return body.data;
}
export async function verifyAdminSession(token: string, signal: AbortSignal, baseUrl = '/api'): Promise<{ name: string }> {
  const data = await readResponse(await fetch(`${baseUrl.replace(/\/$/, '')}/users/myInfo`, {
    headers: { Authorization: `Bearer ${token}` }, credentials: 'include', signal,
  }));
  if (data.userType !== 'ADMIN') throw new AdminAuthError('관리자 계정만 접속할 수 있습니다.', 403);
  return { name: typeof data.name === 'string' ? data.name : '관리자' };
}
export type AdminLoginChallenge = {
  name: string;
  challengeToken: string;
  expiresIn: number;
} & ({ status: 'SETUP_REQUIRED'; otpAuthUri: string } | { status: 'OTP_REQUIRED'; otpAuthUri?: never });

export interface AdminLoginResult {
  status: 'AUTHENTICATED';
  name: string;
  accessToken: string;
  expiresIn: number;
}

function validText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
function validExpiry(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
async function postAdminLogin(path: string, payload: object, signal: AbortSignal, baseUrl: string) {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/admin/login${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', signal,
    body: JSON.stringify(payload),
  });
  if (response.status === 400 || response.status === 401 || response.status === 403 || response.status === 410) {
    throw new AdminAuthError(path
      ? '인증 코드가 올바르지 않거나 인증 시간이 만료되었습니다. 코드를 확인하거나 처음부터 다시 로그인해 주세요.'
      : '이메일과 비밀번호를 확인해 주세요.', response.status);
  }
  return readResponse(response);
}
export async function loginAdmin(email: string, password: string, signal: AbortSignal, baseUrl = '/api'): Promise<AdminLoginChallenge> {
  email = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminAuthError('이메일을 올바르게 입력해 주세요.');
  const data = await postAdminLogin('', { email, password }, signal, baseUrl);
  if (!validText(data.challengeToken) || !validExpiry(data.expiresIn)
    || !['SETUP_REQUIRED', 'OTP_REQUIRED'].includes(data.status)) {
    throw new AdminAuthError('서버의 OTP 인증 응답을 확인할 수 없습니다.');
  }
  const common = { name: validText(data.name) ? data.name : '관리자', challengeToken: data.challengeToken, expiresIn: data.expiresIn };
  if (data.status === 'SETUP_REQUIRED') {
    if (!validText(data.otpAuthUri) || !data.otpAuthUri.startsWith('otpauth://totp/')) {
      throw new AdminAuthError('OTP 등록 정보를 확인할 수 없습니다. 다시 로그인해 주세요.');
    }
    return { ...common, status: 'SETUP_REQUIRED', otpAuthUri: data.otpAuthUri };
  }
  return { ...common, status: 'OTP_REQUIRED' };
}
export async function verifyAdminOtp(challengeToken: string, code: string, signal: AbortSignal, baseUrl = '/api'): Promise<AdminLoginResult> {
  if (!validText(challengeToken) || !/^\d{6}$/.test(code)) throw new AdminAuthError('6자리 인증 코드를 입력해 주세요.');
  const data = await postAdminLogin('/otp', { challengeToken, code }, signal, baseUrl);
  if (data.status !== 'AUTHENTICATED' || !validText(data.accessToken) || !validExpiry(data.expiresIn)) {
    throw new AdminAuthError('로그인 완료 응답을 확인할 수 없습니다.');
  }
  return { status: 'AUTHENTICATED', name: validText(data.name) ? data.name : '관리자', accessToken: data.accessToken, expiresIn: data.expiresIn };
}
