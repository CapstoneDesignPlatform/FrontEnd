import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicAuthRequest, shouldExpireSession, getRoleNextPath, canRefreshRequest } from '../src/api/authRequestPolicy.ts';
test('로그인 실패와 이전 토큰의 401은 새 세션을 삭제하지 않는다', () => {
  assert.equal(isPublicAuthRequest('auth/login'), true);
  assert.equal(isPublicAuthRequest('admin/login'), true);
  assert.equal(isPublicAuthRequest('/api/admin/login/otp'), true);
  assert.equal(shouldExpireSession('/api/admin/login/otp', 'Bearer current', 'current'), false);
  assert.equal(canRefreshRequest('/api/admin/login/otp', new Headers()), false);
  assert.equal(isPublicAuthRequest('auth/kakao/login'), true);
  assert.equal(isPublicAuthRequest('/auth/kakao/signup'), true);
  assert.equal(shouldExpireSession('auth/kakao/login', 'Bearer current', 'current'), false);
  assert.equal(isPublicAuthRequest('/admin/experts'), false);
  assert.equal(shouldExpireSession('admin/login', 'Bearer current', 'current'), false);
  assert.equal(shouldExpireSession('/auth/login', 'Bearer current', 'current'), false);
  assert.equal(shouldExpireSession('/users/myInfo', 'Bearer previous', 'current'), false);
  assert.equal(shouldExpireSession('/users/myInfo', 'Bearer current', 'current'), true);
  assert.equal(shouldExpireSession('/users/myInfo', undefined, null), false);
});
test('계정 역할과 맞지 않는 복귀 경로를 사용하지 않는다', () => {
  assert.equal(getRoleNextPath('/expert/dashboard', 'client'), null);
  assert.equal(getRoleNextPath('/client/company-info', 'expert'), null);
  assert.equal(getRoleNextPath('/client/company-info', 'client'), '/client/company-info');
  assert.equal(getRoleNextPath('//example.com', 'client'), null);
  assert.equal(getRoleNextPath('/admin/login', 'client'), null);
});
test('refresh·전화 인증·로그아웃은 세션 만료 처리에서 제외한다', () => {
  for (const url of ['/api/auth/refresh', '/auth/logout', '/auth/phone/send', '/auth/phone/verify']) {
    assert.equal(isPublicAuthRequest(url), true);
    assert.equal(shouldExpireSession(url, 'Bearer current', 'current'), false);
  }
});

test('비회원 전화 토큰과 guest 경로는 회원 토큰 갱신에서 제외한다', () => {
  assert.equal(canRefreshRequest('/api/users/myInfo', new Headers()), true);
  assert.equal(canRefreshRequest('/api/announcements/ABC', new Headers({ 'X-Phone-Token': 'guest' })), false);
  assert.equal(canRefreshRequest('/api/announcements/guest/ABC', new Headers()), false);
  assert.equal(canRefreshRequest('/api/auth/refresh', new Headers()), false);
});
