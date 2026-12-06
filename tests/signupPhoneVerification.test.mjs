import test from 'node:test';
import assert from 'node:assert/strict';
import { validSignupVerification } from '../src/app/utils/signupPhoneVerification.ts';

const verified = { phone: '01012345678', phoneToken: 'phone-token', expiresAt: 1_800_000 };
test('가입 인증은 같은 번호와 유효한 토큰에만 적용된다', () => {
  assert.equal(validSignupVerification(verified, verified.phone, 1000), true);
  assert.equal(validSignupVerification(verified, '01098765432', 1000), false);
  assert.equal(validSignupVerification(null, verified.phone, 1000), false);
  assert.equal(validSignupVerification({ ...verified, phoneToken: '' }, verified.phone, 1000), false);
});
test('제출 시각에 만료를 검사하고 전송에 필요한 5초 여유를 둔다', () => {
  assert.equal(validSignupVerification(verified, verified.phone, verified.expiresAt - 5001), true);
  assert.equal(validSignupVerification(verified, verified.phone, verified.expiresAt - 5000), false);
  assert.equal(validSignupVerification(verified, verified.phone, verified.expiresAt + 1), false);
});
