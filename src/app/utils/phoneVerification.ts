export const CODE_LENGTH = 6;
export const CODE_TTL_SECONDS = 180;
export const RESEND_COOLDOWN_SECONDS = 30;
export const MAX_ATTEMPTS = 5;
export const SESSION_TTL_SECONDS = 30 * 60;

/** 발송한 확인번호 1건. 시각은 모두 밀리초 타임스탬프다. */
export interface IssuedCode {
  phone: string;
  code: string;
  issuedAt: number;
  attempts: number;
}

export interface GuestSession {
  phone: string;
  verifiedAt: number;
}

export type ConfirmFailure = "mismatch" | "expired" | "locked" | "not-requested";

/** 휴대폰 번호(숫자만)가 올바르면 빈 문자열, 아니면 안내 문구를 돌려준다. */
export function phoneError(digits: string): string {
  if (!/^\d{11}$/.test(digits)) return "휴대폰 번호 11자리를 정확히 입력해 주세요.";
  if (!digits.startsWith("010")) return "010으로 시작하는 휴대폰 번호를 입력해 주세요.";
  return "";
}

function secondsLeft(until: number, now: number) {
  return Math.max(0, Math.ceil((until - now) / 1000));
}

export function secondsUntilExpiry(issued: IssuedCode, now: number) {
  return secondsLeft(issued.issuedAt + CODE_TTL_SECONDS * 1000, now);
}

/** 같은 번호로 확인번호를 다시 받으려면 기다려야 하는 시간(초). */
export function secondsUntilResend(issued: IssuedCode | null, phone: string, now: number) {
  if (!issued || issued.phone !== phone) return 0;
  return secondsLeft(issued.issuedAt + RESEND_COOLDOWN_SECONDS * 1000, now);
}

/**
 * 입력한 확인번호를 검사한다. 확인번호는 한 번 맞으면 폐기하고,
 * MAX_ATTEMPTS번 틀리면 잠가서 새로 받아야 한다. 입력값은 바꾸지 않는다.
 */
export function confirmCode(
  issued: IssuedCode | null,
  phone: string,
  input: string,
  now: number,
): { ok: true; issued: null } | { ok: false; reason: ConfirmFailure; remainingAttempts: number; issued: IssuedCode | null } {
  if (!issued || issued.phone !== phone) {
    return { ok: false, reason: "not-requested", remainingAttempts: 0, issued };
  }
  if (issued.attempts >= MAX_ATTEMPTS) {
    return { ok: false, reason: "locked", remainingAttempts: 0, issued };
  }
  if (secondsUntilExpiry(issued, now) === 0) {
    return { ok: false, reason: "expired", remainingAttempts: 0, issued };
  }
  if (input === issued.code) return { ok: true, issued: null };

  const attempts = issued.attempts + 1;
  const remainingAttempts = MAX_ATTEMPTS - attempts;
  return {
    ok: false,
    reason: remainingAttempts === 0 ? "locked" : "mismatch",
    remainingAttempts,
    issued: { ...issued, attempts },
  };
}

/** 휴대폰 확인을 마친 조회 세션이 아직 유효한지. */
export function isSessionValid(session: GuestSession | null, now: number): session is GuestSession {
  return Boolean(session) && secondsLeft(session!.verifiedAt + SESSION_TTL_SECONDS * 1000, now) > 0;
}

/** 저장된 값을 조회 세션으로 해석한다. 형식이 맞지 않으면 null을 돌려준다. */
export function parseGuestSession(saved: unknown): GuestSession | null {
  if (typeof saved !== "object" || saved === null) return null;

  const { phone, verifiedAt } = saved as Record<string, unknown>;
  if (typeof phone !== "string" || phoneError(phone)) return null;
  if (typeof verifiedAt !== "number" || !Number.isFinite(verifiedAt)) return null;
  return { phone, verifiedAt };
}
