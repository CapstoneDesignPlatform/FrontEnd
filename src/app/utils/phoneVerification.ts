// 서버(휴대폰 인증 API)의 규칙. 서버가 남은 시간을 내려주지 않아 화면 표시용으로 같은 값을 둔다.
export const CODE_LENGTH = 6;
export const CODE_TTL_SECONDS = 180;
export const RESEND_COOLDOWN_SECONDS = 60;
export const MAX_ATTEMPTS = 5;

/** 발송한 확인번호 1건. 시각은 모두 밀리초 타임스탬프다. */
export interface IssuedCode {
  phone: string;
  code: string;
  issuedAt: number;
  attempts: number;
}

/** 휴대폰 인증을 마치고 받은 토큰. 비회원 API에 X-Phone-Token 헤더로 보낸다. */
export interface GuestSession {
  phone: string;
  phoneToken: string;
  /** 토큰이 만료되는 시각(밀리초 타임스탬프). */
  expiresAt: number;
}

export type ConfirmFailure = "mismatch" | "expired" | "locked" | "not-requested";

/** 숫자만 남긴다. 서버는 하이픈이 있어도 없어도 받는다. */
export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** 인증된 번호를 기업 정보 API가 받는 하이픈 형식으로 변환한다. */
export function formatGuestContact(value: string): string {
  return phoneDigits(value).replace(/^(01[016789])(\d{3,4})(\d{4})$/, "$1-$2-$3");
}

/** 휴대폰 번호(숫자만)가 올바르면 빈 문자열, 아니면 안내 문구를 돌려준다. */
export function phoneError(digits: string): string {
  return /^01[016789]\d{7,8}$/.test(digits) ? "" : "올바른 휴대폰 번호를 입력해 주세요.";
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
 * 입력한 확인번호를 검사한다. 예시 서버가 실제 서버와 같은 규칙으로 동작하도록 쓰는 함수다.
 * 확인번호는 한 번 맞으면 폐기하고, MAX_ATTEMPTS번 틀리면 잠가서 새로 받아야 한다. 입력값은 바꾸지 않는다.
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

/** 인증 결과로 조회 세션을 만든다. expiresIn은 서버가 준 유효 시간(초)이다. */
export function createGuestSession(phone: string, phoneToken: string, expiresIn: number, now: number): GuestSession {
  return { phone, phoneToken, expiresAt: now + expiresIn * 1000 };
}

/** 토큰이 아직 유효한지. 만료 직전에 보낸 요청이 거절되지 않도록 5초 여유를 둔다. */
export function isSessionValid(session: GuestSession | null, now: number): session is GuestSession {
  return session !== null && session.expiresAt - 5000 > now;
}

/** 저장된 값을 조회 세션으로 해석한다. 형식이 맞지 않으면 null을 돌려준다. */
export function parseGuestSession(saved: unknown): GuestSession | null {
  if (typeof saved !== "object" || saved === null) return null;

  const { phone, phoneToken, expiresAt } = saved as Record<string, unknown>;
  if (typeof phone !== "string" || phoneError(phone)) return null;
  if (typeof phoneToken !== "string" || !phoneToken) return null;
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) return null;
  return { phone, phoneToken, expiresAt };
}
