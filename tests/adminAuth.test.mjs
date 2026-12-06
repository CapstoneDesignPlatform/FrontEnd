import test from 'node:test';
import assert from 'node:assert/strict';
import { loginAdmin, verifyAdminOtp, verifyAdminSession } from '../src/api/adminAuth.ts';
const ok = data => Response.json({ success: true, data });
const challenge = { status: 'SETUP_REQUIRED', name: '테스트 관리자', challengeToken: 'temporary-test', otpAuthUri: 'otpauth://totp/test?secret=TEST', expiresIn: 300, accessToken: null };

test('이메일과 비밀번호로 등록용 challenge를 요청하며 관리자 세션은 생성하지 않는다', async t => {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url);
    assert.deepEqual(JSON.parse(options.body), { email: 'admin@example.test', password: 'input-password' });
    assert.equal(options.headers.Authorization, undefined);
    return ok(challenge);
  });
  const result = await loginAdmin(' admin@example.test ', 'input-password', new AbortController().signal);
  assert.equal(result.status, 'SETUP_REQUIRED');
  assert.equal(result.otpAuthUri, challenge.otpAuthUri);
  assert.equal(result.accessToken, undefined);
  assert.deepEqual(urls, ['/api/admin/login']);
});

test('등록된 계정은 QR 없이 OTP 단계로 진행한다', async t => {
  t.mock.method(globalThis, 'fetch', async () => ok({ ...challenge, status: 'OTP_REQUIRED', otpAuthUri: null }));
  const result = await loginAdmin(' admin@example.test ', 'pw', new AbortController().signal);
  assert.equal(result.status, 'OTP_REQUIRED');
  assert.equal(result.otpAuthUri, undefined);
});

test('OTP 앞자리 0을 보존해 제출하고 refresh token 없이 인증을 완료한다', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/admin/login/otp');
    assert.deepEqual(JSON.parse(options.body), { challengeToken: 'temporary-test', code: '012345' });
    return ok({ status: 'AUTHENTICATED', name: '관리자', accessToken: 'admin-access', expiresIn: 7200 });
  });
  const result = await verifyAdminOtp('temporary-test', '012345', new AbortController().signal);
  assert.equal(result.accessToken, 'admin-access');
  assert.equal(result.refreshToken, undefined);
});

test('잘못된 challenge 응답과 등록 QR 누락을 거절한다', async t => {
  for (const data of [{ ...challenge, status: 'AUTHENTICATED' }, { ...challenge, challengeToken: '' }, { ...challenge, expiresIn: 0 }, { ...challenge, otpAuthUri: null }]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => ok(data));
    await assert.rejects(loginAdmin(' admin@example.test ', 'pw', new AbortController().signal));
    mock.mock.restore();
  }
});

test('미완료 OTP 응답과 access token 누락을 거절한다', async t => {
  for (const data of [challenge, { status: 'AUTHENTICATED', accessToken: '', expiresIn: 7200 }, { status: 'AUTHENTICATED', accessToken: 'test', expiresIn: -1 }]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => ok(data));
    await assert.rejects(verifyAdminOtp('challenge', '123456', new AbortController().signal));
    mock.mock.restore();
  }
});

test('유효하지 않은 이메일과 OTP는 요청 전에 거절한다', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('요청하면 안 됨'); });
  for (const email of ['', 'admin', 'admin@', 'admin @example.test']) await assert.rejects(loginAdmin(email, 'pw', new AbortController().signal));
  for (const code of ['12345', '1234567', 'abcdef']) await assert.rejects(verifyAdminOtp('challenge', code, new AbortController().signal));
  assert.equal(mock.mock.callCount(), 0);
});

test('OTP 코드 오류와 만료를 재시도 안내로 전달한다', async t => {
  for (const status of [400, 401, 403, 410, 429, 500]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status }));
    await assert.rejects(verifyAdminOtp('challenge', '123456', new AbortController().signal), error => error.status === status);
    mock.mock.restore();
  }
});

test('세션 확인은 서버의 관리자 역할을 검증한다', async t => {
  t.mock.method(globalThis, 'fetch', async () => ok({ userType: 'CLIENT' }));
  await assert.rejects(verifyAdminSession('token', new AbortController().signal), error => error.status === 403);
});
