import type { PaidGrade } from "../../api/subscriptionMappers";

/**
 * 결제를 시작하면서 이 탭에 적어 두는 진행 상황.
 * 휴대폰에서는 결제창이 화면을 통째로 옮겼다가 돌아오고, 결제 도중 새로고침할 수도 있어서
 * 돌아왔을 때 같은 결제를 이어 가려면 이 값이 필요하다.
 */
export interface SavedCheckout {
  planId: number;
  grade: PaidGrade;
  /** 서버가 준 등록 번호(registration_id). */
  registrationId: string;
  /** 적어 둔 시각(밀리초 타임스탬프). */
  savedAt: number;
  /** 카드 등록을 마친 뒤에만 있다. 있으면 첫 결제를 요청했거나 요청하려던 상태다. */
  billingKey?: string;
  /** billingKey와 함께 있다. 같은 결제를 다시 보낼 때 그대로 쓴다. */
  idempotencyKey?: string;
}

/** 이보다 오래된 기록은 쓰지 않는다. 카드 등록 준비는 15분 동안만 유효하다. */
export const CHECKOUT_MAX_AGE_MS = 30 * 60 * 1000;

const idempotencyKeyPattern = /^[A-Za-z0-9._:-]{1,128}$/;

function nonEmptyText(value: unknown, maxLength: number): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength ? value : null;
}

/** 저장된 값을 진행 상황으로 해석한다. 형식이 맞지 않거나 오래됐으면 null을 돌려준다. */
export function parseSavedCheckout(saved: unknown, now: number): SavedCheckout | null {
  if (typeof saved !== "object" || saved === null) return null;

  const { planId, grade, registrationId, savedAt, billingKey, idempotencyKey } = saved as Record<string, unknown>;
  if (typeof planId !== "number" || !Number.isSafeInteger(planId) || planId <= 0) return null;
  if (grade !== "special" && grade !== "premium") return null;
  const registration = nonEmptyText(registrationId, 64);
  if (!registration) return null;
  if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
  // 시계가 조금 어긋난 경우는 봐주되, 한참 뒤 시각이나 오래된 기록은 버린다.
  if (savedAt > now + 60_000 || now - savedAt > CHECKOUT_MAX_AGE_MS) return null;

  const checkout: SavedCheckout = { planId, grade, registrationId: registration, savedAt };
  if (billingKey === undefined && idempotencyKey === undefined) return checkout;

  const key = nonEmptyText(billingKey, 4096);
  if (!key || typeof idempotencyKey !== "string" || !idempotencyKeyPattern.test(idempotencyKey)) return null;
  return { ...checkout, billingKey: key, idempotencyKey };
}

/** 결제창에서 돌아온 주소에 붙어 있던 결과. */
export interface CardWindowReturn {
  /** 카드 등록에 성공했을 때의 빌링키. 실패했으면 null이다. */
  billingKey: string | null;
  /** 실패했을 때 결제 대행사가 준 사유. 없을 수 있다. */
  failureMessage: string | null;
}

// 결제창이 주소에 붙이는 이름. 문서에 표기가 정해져 있지 않아 두 가지 표기를 모두 읽는다.
const billingKeyParams = ["billingKey", "billing_key"];
const failureMessageParams = ["message", "pgMessage", "pg_message"];
const cardWindowParams = [
  ...billingKeyParams,
  ...failureMessageParams,
  "code",
  "pgCode",
  "pg_code",
  "transactionType",
  "transaction_type",
  "billingIssueToken",
  "billing_issue_token",
];

function firstParam(params: URLSearchParams, names: string[]): string {
  for (const name of names) {
    const value = params.get(name)?.trim();
    if (value) return value;
  }
  return "";
}

/** 주소의 검색어에서 결제창 결과를 읽는다. 결제창에서 돌아온 주소가 아니면 null이다. */
export function readCardWindowReturn(search: string): CardWindowReturn | null {
  const params = new URLSearchParams(search);
  const billingKey = firstParam(params, billingKeyParams);
  const failed = Boolean(params.get("code")?.trim());
  if (!billingKey && !failed) return null;

  // 오류 코드가 있으면 실패다. 수동 승인용 값(NEEDS_CONFIRMATION)은 서버가 처리하지 않는 방식이라 실패로 본다.
  if (failed || billingKey === "NEEDS_CONFIRMATION") {
    return { billingKey: null, failureMessage: firstParam(params, failureMessageParams) || null };
  }
  return { billingKey, failureMessage: null };
}

/** 주소에 결제창이 붙인 값이 하나라도 있는지. */
export function hasCardWindowParams(search: string): boolean {
  const params = new URLSearchParams(search);
  return cardWindowParams.some((name) => params.has(name));
}

/** 결제창이 붙인 값을 뺀 검색어. 빌링키가 주소창과 방문 기록, 다른 화면으로 가는 링크에 남지 않게 한다. */
export function stripCardWindowParams(search: string): string {
  const params = new URLSearchParams(search);
  for (const name of cardWindowParams) params.delete(name);
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}

/** 화면을 다시 열었을 때 이어서 할 일. */
export type CheckoutResume =
  /** 이어 갈 결제가 없다. */
  | { kind: "none" }
  /** 카드 등록을 시작만 하고 결과 없이 돌아왔다. 기록만 지우면 된다. */
  | { kind: "abandoned" }
  /** 결제창에서 돌아왔는데 어떤 결제였는지 기록이 없다. */
  | { kind: "lost" }
  /** 결제창에서 카드 등록을 마치지 못했다. */
  | { kind: "card-failed"; checkout: SavedCheckout; failureMessage: string | null }
  /** 첫 결제를 요청한다. idempotencyKey가 있으면 이전에 보낸 요청을 같은 키로 다시 보내는 것이다. */
  | { kind: "pay"; checkout: SavedCheckout; billingKey: string; idempotencyKey: string | null };

/** 저장해 둔 진행 상황과 결제창 결과를 보고 이어서 할 일을 정한다. */
export function planCheckoutResume(saved: SavedCheckout | null, returned: CardWindowReturn | null): CheckoutResume {
  if (!saved) return returned ? { kind: "lost" } : { kind: "none" };

  // 이미 결제를 요청했던 건이면 결제창 결과와 상관없이 같은 요청으로 결과를 확인한다.
  if (saved.billingKey && saved.idempotencyKey) {
    return { kind: "pay", checkout: saved, billingKey: saved.billingKey, idempotencyKey: saved.idempotencyKey };
  }
  if (!returned) return { kind: "abandoned" };
  if (!returned.billingKey) return { kind: "card-failed", checkout: saved, failureMessage: returned.failureMessage };
  return { kind: "pay", checkout: saved, billingKey: returned.billingKey, idempotencyKey: null };
}
