import assert from "node:assert/strict";
import test from "node:test";
import {
  CODE_TTL_SECONDS,
  MAX_ATTEMPTS,
  RESEND_COOLDOWN_SECONDS,
  SESSION_TTL_SECONDS,
  confirmCode,
  isSessionValid,
  parseGuestSession,
  phoneError,
  secondsUntilExpiry,
  secondsUntilResend,
} from "../src/app/utils/phoneVerification.ts";

const phone = "01012345678";
const issued = { phone, code: "123456", issuedAt: 1_000_000, attempts: 0 };
const at = (seconds) => issued.issuedAt + seconds * 1000;

test("010으로 시작하는 11자리 숫자만 휴대폰 번호로 받는다", () => {
  assert.equal(phoneError(phone), "");
  for (const value of ["", "0101234567", "010123456789", "010-1234-5678", "0101234567a"]) {
    assert.match(phoneError(value), /11자리/, value);
  }
  assert.match(phoneError("01112345678"), /010으로 시작/);
});

test("확인번호가 맞으면 인증하고 확인번호를 폐기한다", () => {
  assert.deepEqual(confirmCode(issued, phone, "123456", at(10)), { ok: true, issued: null });
});

test("확인번호가 틀리면 시도 횟수를 늘리고 남은 횟수를 알려준다", () => {
  const result = confirmCode(issued, phone, "000000", at(10));

  assert.equal(result.ok, false);
  assert.equal(result.reason, "mismatch");
  assert.equal(result.remainingAttempts, MAX_ATTEMPTS - 1);
  assert.equal(result.issued.attempts, 1);
  assert.equal(issued.attempts, 0);
});

test("마지막 시도까지 틀리면 잠그고, 잠긴 뒤에는 맞는 번호도 받지 않는다", () => {
  const lastTry = confirmCode({ ...issued, attempts: MAX_ATTEMPTS - 1 }, phone, "000000", at(10));

  assert.equal(lastTry.reason, "locked");
  assert.equal(lastTry.remainingAttempts, 0);

  const afterLock = confirmCode(lastTry.issued, phone, "123456", at(11));

  assert.equal(afterLock.ok, false);
  assert.equal(afterLock.reason, "locked");
});

test("유효시간이 지난 확인번호는 맞아도 받지 않는다", () => {
  assert.equal(confirmCode(issued, phone, "123456", at(CODE_TTL_SECONDS - 1)).ok, true);

  const expired = confirmCode(issued, phone, "123456", at(CODE_TTL_SECONDS));

  assert.equal(expired.ok, false);
  assert.equal(expired.reason, "expired");
  assert.equal(expired.issued.attempts, 0);
});

test("확인번호를 받지 않았거나 다른 번호로 받았으면 확인하지 않는다", () => {
  assert.equal(confirmCode(null, phone, "123456", at(10)).reason, "not-requested");
  assert.equal(confirmCode(issued, "01099998888", "123456", at(10)).reason, "not-requested");
});

test("남은 유효시간과 재발송 대기 시간을 초 단위로 올림해 알려준다", () => {
  assert.equal(secondsUntilExpiry(issued, at(0)), CODE_TTL_SECONDS);
  assert.equal(secondsUntilExpiry(issued, at(0.5)), CODE_TTL_SECONDS);
  assert.equal(secondsUntilExpiry(issued, at(CODE_TTL_SECONDS + 5)), 0);

  assert.equal(secondsUntilResend(issued, phone, at(0)), RESEND_COOLDOWN_SECONDS);
  assert.equal(secondsUntilResend(issued, phone, at(RESEND_COOLDOWN_SECONDS)), 0);
  assert.equal(secondsUntilResend(issued, "01099998888", at(0)), 0);
  assert.equal(secondsUntilResend(null, phone, at(0)), 0);
});

test("조회 세션은 정해진 시간 동안만 유효하다", () => {
  const session = { phone, verifiedAt: 1_000_000 };

  assert.equal(isSessionValid(session, session.verifiedAt + (SESSION_TTL_SECONDS - 1) * 1000), true);
  assert.equal(isSessionValid(session, session.verifiedAt + SESSION_TTL_SECONDS * 1000), false);
  assert.equal(isSessionValid(null, session.verifiedAt), false);
});

test("형식이 맞지 않는 저장 값은 조회 세션으로 쓰지 않는다", () => {
  assert.deepEqual(parseGuestSession({ phone, verifiedAt: 5, extra: true }), { phone, verifiedAt: 5 });
  for (const saved of [null, "x", {}, { phone }, { phone: "010", verifiedAt: 5 }, { phone, verifiedAt: "5" }]) {
    assert.equal(parseGuestSession(saved), null, JSON.stringify(saved));
  }
});
