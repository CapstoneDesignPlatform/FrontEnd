import {
  parseSavedCheckout,
  planCheckoutResume,
  readCardWindowReturn,
  type CardWindowReturn,
  type SavedCheckout,
} from "../app/utils/subscriptionCheckout";
import { apiClient, ApiError } from "./apiClient";
import { cardRegistrationFailureMessage, requestCardRegistration } from "./portone";
import {
  mapCurrentSubscription,
  mapSubscriptionPayment,
  mapSubscriptionPayments,
  mapSubscriptionPlans,
  mapSubscriptionRegistration,
  paymentFailureMessage,
  paymentOutcome,
  shouldResendFirstPayment,
  type CurrentSubscription,
  type PaidGrade,
  type SubscriptionPayment,
  type SubscriptionPlan,
} from "./subscriptionMappers";

/** 화면에 보여 준 자동 결제 동의 문구의 버전. 문구를 바꾸면 함께 올린다. */
const AUTO_RENEW_CONSENT_VERSION = "v1";

/** 구독 API 실패. status 0은 응답을 받지 못했거나 해석하지 못한 경우다. */
export class SubscriptionApiError extends Error {
  status: number;
  /** 구독 전용 오류 코드(SUBSCRIPTION_...). 없을 수 있다. */
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "SubscriptionApiError";
    this.status = status;
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function userMessage(status: number, code: string | undefined, serverMessage: string) {
  if (code === "SUBSCRIPTION_PROVIDER_UNAVAILABLE") {
    return "구독 결제가 아직 열리지 않았습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (code === "SUBSCRIPTION_REGISTRATION_EXISTS") {
    return "다른 등급으로 시작한 결제가 남아 있습니다. 15분 뒤 다시 시도하거나 처음 선택한 등급으로 진행해 주세요.";
  }
  if (code === "SUBSCRIPTION_REGISTRATION_EXPIRED" || code === "SUBSCRIPTION_REGISTRATION_NOT_FOUND") {
    return "결제 준비 시간(15분)이 지났습니다. 등급 선택부터 다시 진행해 주세요.";
  }
  if (code === "SUBSCRIPTION_NOT_ACTIVE") {
    return "자동 결제를 설정할 수 있는 구독이 없습니다. 구독 상태를 다시 확인해 주세요.";
  }
  if (status === 401) return "로그인이 필요합니다. 다시 로그인해 주세요.";
  if (status === 403) return "전문가 회원만 구독할 수 있습니다.";
  return serverMessage || "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

function toSubscriptionError(error: unknown): SubscriptionApiError {
  if (error instanceof SubscriptionApiError) return error;
  if (error instanceof ApiError) {
    // 실패 응답: { success: false, message, data: { code } }. data는 없을 수 있다.
    const payload = isRecord(error.payload) ? error.payload : {};
    const code = isRecord(payload.data) && typeof payload.data.code === "string" ? payload.data.code : undefined;
    const serverMessage = typeof payload.message === "string" ? payload.message : "";
    return new SubscriptionApiError(error.status, userMessage(error.status, code, serverMessage), code);
  }
  // 응답 형식이 달라 해석하지 못한 경우는 그 안내를 그대로 보여준다.
  if (error instanceof Error && !(error instanceof TypeError)) return new SubscriptionApiError(0, error.message);
  return new SubscriptionApiError(0, "서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.");
}

async function call<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    throw toSubscriptionError(error);
  }
}

/** 첫 결제 요청 1건. 응답을 받지 못해 다시 보낼 때는 이 값을 그대로 다시 쓴다. */
export interface FirstPaymentAttempt {
  planId: number;
  registrationId: string;
  billingKey: string;
  idempotencyKey: string;
}

/** 전문가 구독 API. 순서와 형식은 정기결제 API 명세를 따른다. */
export const subscriptionApi = {
  /** GET /subscription-plans */
  getPlans() {
    return call(async () => mapSubscriptionPlans(await apiClient.get<unknown>("/subscription-plans")));
  },

  /** GET /expert/me/subscription */
  getCurrent() {
    return call(async () => mapCurrentSubscription(await apiClient.get<unknown>("/expert/me/subscription")));
  },

  /** POST /expert/me/subscription-registration. 같은 상품이면 15분 안에는 같은 등록 건을 돌려준다. */
  prepare(planId: number) {
    return call(async () =>
      mapSubscriptionRegistration(
        await apiClient.post<unknown>("/expert/me/subscription-registration", { body: { plan_id: planId } }),
      ),
    );
  },

  /** POST /expert/me/subscriptions. 카드를 등록한 뒤 첫 결제를 요청한다. 201, 200, 202 모두 결제 객체를 돌려준다. */
  payFirst(attempt: FirstPaymentAttempt) {
    return call(async () =>
      mapSubscriptionPayment(
        await apiClient.post<unknown>("/expert/me/subscriptions", {
          headers: { "Idempotency-Key": attempt.idempotencyKey },
          body: {
            plan_id: attempt.planId,
            registration_id: attempt.registrationId,
            registration_token: attempt.billingKey,
          },
        }),
      ),
    );
  },

  /** GET /expert/me/subscription/payments/{orderId} */
  getPayment(orderId: string) {
    return call(async () =>
      mapSubscriptionPayment(
        await apiClient.get<unknown>(`/expert/me/subscription/payments/${encodeURIComponent(orderId)}`),
      ),
    );
  },

  /** GET /expert/me/subscription/payments. 최근 결제부터 20건씩 준다. page는 1부터 센다. */
  getPayments(page = 1) {
    return call(async () =>
      mapSubscriptionPayments(await apiClient.get<unknown>("/expert/me/subscription/payments", { query: { page } })),
    );
  },

  /**
   * PUT /expert/me/subscription/auto-renew. 자동 결제를 켜거나 끈다.
   * 켤 때는 화면에서 받은 정기결제 동의를 함께 보내므로, 동의를 받은 뒤에만 불러야 한다.
   * 끄면 이미 낸 기간은 그대로 쓰고 다음 결제만 멈춘다.
   */
  setAutoRenew(enabled: boolean) {
    return call(async () =>
      mapCurrentSubscription(
        await apiClient.request<unknown>("/expert/me/subscription/auto-renew", {
          method: "PUT",
          body: enabled
            ? { enabled: true, consented: true, consent_version: AUTO_RENEW_CONSENT_VERSION }
            : { enabled: false },
        }),
      ),
    );
  },
};

export type CheckoutResult =
  /** 결제 완료. renewal이 null이면 결제는 됐지만 자동 갱신 설정을 저장하지 못한 것이다. */
  | { kind: "paid"; payment: SubscriptionPayment; renewal: CurrentSubscription | null }
  | { kind: "failed"; message: string }
  /** 결제 결과가 아직 정해지지 않았다. 주문번호로 다시 확인한다. */
  | { kind: "pending"; payment: SubscriptionPayment }
  /**
   * 결제 결과를 받지 못하고 멈췄다. attempt가 있으면 결제가 이미 됐을 수 있으므로
   * 새로 시작하지 말고 같은 attempt로 다시 확인해야 한다.
   */
  | { kind: "stopped"; message: string; attempt: FirstPaymentAttempt | null };

// 진행 중인 결제는 이 탭에만 적어 둔다(sessionStorage). 결과가 정해지면 바로 지운다.
const checkoutKey = "jindanmatch.subscriptionCheckout.v1";

function readSavedCheckout(): SavedCheckout | null {
  try {
    return parseSavedCheckout(JSON.parse(window.sessionStorage.getItem(checkoutKey) ?? "null"), Date.now());
  } catch {
    return null;
  }
}

function saveCheckout(checkout: SavedCheckout) {
  try {
    window.sessionStorage.setItem(checkoutKey, JSON.stringify(checkout));
  } catch {
    // 저장하지 못해도 이 화면에 머무는 동안의 결제는 그대로 진행된다.
  }
}

function clearSavedCheckout() {
  try {
    window.sessionStorage.removeItem(checkoutKey);
  } catch {
    // 지우지 못한 기록은 30분이 지나면 쓰지 않는다.
  }
}

/**
 * 첫 결제 요청에 붙이는 중복 방지 키. 같은 키로 다시 보내면 서버가 새로 결제하지 않고 처음 결과를 돌려준다.
 * randomUUID는 https(또는 localhost)에서만 쓸 수 있어, 없으면 같은 길이의 무작위 값을 직접 만든다.
 */
function newIdempotencyKey(): string {
  if (typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** 결제창이 화면을 옮겼다가 돌아올 주소. 구독 결제 화면이 돌아온 결과를 이어서 처리한다. */
const cardWindowReturnUrl = () => `${window.location.origin}/expert/subscription`;

/** 결제 응답을 화면이 쓸 결과로 바꾼다. 결제가 완료됐으면 자동 갱신까지 켠다. */
async function settle(payment: SubscriptionPayment): Promise<CheckoutResult> {
  const outcome = paymentOutcome(payment.status);
  if (outcome === "failed") return { kind: "failed", message: paymentFailureMessage(payment.failureCode) };
  if (outcome === "pending") return { kind: "pending", payment };
  try {
    return { kind: "paid", payment, renewal: await subscriptionApi.setAutoRenew(true) };
  } catch {
    // 결제는 이미 끝났다. 자동 갱신 설정만 화면에서 다시 시도한다.
    return { kind: "paid", payment, renewal: null };
  }
}

function stopped(error: unknown, attempt: FirstPaymentAttempt | null): CheckoutResult {
  return { kind: "stopped", message: toSubscriptionError(error).message, attempt };
}

/** 첫 결제를 요청한다. 결과가 정해지면 진행 기록을 지우고, 결과를 모르면 같은 요청을 다시 보낼 수 있게 남겨 둔다. */
async function sendFirstPayment(attempt: FirstPaymentAttempt): Promise<CheckoutResult> {
  let payment: SubscriptionPayment;
  try {
    payment = await subscriptionApi.payFirst(attempt);
  } catch (error) {
    const { status, code } = toSubscriptionError(error);
    if (!shouldResendFirstPayment(status, code)) {
      clearSavedCheckout();
      return stopped(error, null);
    }
    return {
      kind: "stopped",
      message: "결제 결과를 확인하지 못했습니다. 결제가 이미 승인됐을 수 있으니 아래 버튼으로 결과를 다시 확인해 주세요. 다시 눌러도 새로 결제되지 않습니다.",
      attempt,
    };
  }
  // 주문이 만들어졌다. 이후에는 주문번호로 결과를 확인한다.
  clearSavedCheckout();
  return settle(payment);
}

/**
 * 구독을 시작한다: 등록 준비 → 포트원 창에서 카드 등록 → 첫 결제.
 * unconfirmed가 있으면(이전 요청의 결과를 받지 못한 경우) 카드를 다시 등록하지 않고 같은 요청을 다시 보낸다.
 */
export async function startSubscription(
  plan: SubscriptionPlan,
  planName: string,
  unconfirmed: FirstPaymentAttempt | null,
): Promise<CheckoutResult> {
  if (unconfirmed) return sendFirstPayment(unconfirmed);

  let attempt: FirstPaymentAttempt;
  try {
    const registration = await subscriptionApi.prepare(plan.planId);
    // 휴대폰에서는 결제창이 화면을 옮겼다가 돌아오므로, 돌아왔을 때 이어 갈 수 있게 먼저 적어 둔다.
    const checkout: SavedCheckout = {
      planId: plan.planId,
      grade: plan.grade,
      registrationId: registration.registrationId,
      savedAt: Date.now(),
    };
    saveCheckout(checkout);

    const card = await requestCardRegistration({
      issueId: registration.registrationId,
      customerId: registration.customerRef,
      issueName: `진단매치 ${planName} 구독`,
      amount: plan.amount,
      redirectUrl: cardWindowReturnUrl(),
    });
    if (!card.ok) {
      if (!card.mayReturn) clearSavedCheckout();
      return { kind: "stopped", message: card.message, attempt: null };
    }

    attempt = {
      planId: plan.planId,
      registrationId: registration.registrationId,
      billingKey: card.billingKey,
      idempotencyKey: newIdempotencyKey(),
    };
    saveCheckout({ ...checkout, billingKey: attempt.billingKey, idempotencyKey: attempt.idempotencyKey });
  } catch (error) {
    clearSavedCheckout();
    return stopped(error, null);
  }
  return sendFirstPayment(attempt);
}

/** 결과가 정해지지 않았던 결제를 주문번호로 다시 확인한다. */
export async function recheckSubscriptionPayment(orderId: string): Promise<CheckoutResult> {
  try {
    return await settle(await subscriptionApi.getPayment(orderId));
  } catch (error) {
    return stopped(error, null);
  }
}

/** 화면을 다시 열었을 때 이어서 처리한 결제. grade는 어떤 등급의 결제였는지(모르면 null)다. */
export interface ResumedCheckout {
  grade: PaidGrade | null;
  result: CheckoutResult;
}

// 결제창에서 돌아온 주소의 결과. 주소에서 값을 지운 뒤에도 이어 갈 수 있게 메모리에만 잠깐 둔다.
let capturedReturn: CardWindowReturn | null = null;
// 이어 가는 중인 처리. 화면이 두 번 그려져도(개발 모드의 StrictMode) 결제 요청은 한 번만 보낸다.
let resumeRun: Promise<ResumedCheckout | null> | null = null;

/** 결제창에서 돌아온 주소라면 그 결과를 기억해 둔다. 화면이 주소에서 값을 지우기 전에 부른다. */
export function captureCardWindowReturn(search: string) {
  capturedReturn = readCardWindowReturn(search) ?? capturedReturn;
}

/** 이어서 처리할 결제가 있는지: 결제창에서 돌아왔거나, 결제 결과를 받기 전에 화면이 다시 열린 경우다. */
export function hasCheckoutToResume(search: string): boolean {
  if (resumeRun) return true;
  const { kind } = planCheckoutResume(readSavedCheckout(), capturedReturn ?? readCardWindowReturn(search));
  return kind !== "none" && kind !== "abandoned";
}

async function resume(): Promise<ResumedCheckout | null> {
  const returned = capturedReturn;
  capturedReturn = null;
  const next = planCheckoutResume(readSavedCheckout(), returned);

  if (next.kind === "none") return null;
  if (next.kind === "abandoned") {
    clearSavedCheckout();
    return null;
  }
  if (next.kind === "lost") {
    return {
      grade: null,
      result: { kind: "stopped", message: "결제 진행 정보를 찾지 못했습니다. 등급 선택부터 다시 진행해 주세요.", attempt: null },
    };
  }
  if (next.kind === "card-failed") {
    clearSavedCheckout();
    return {
      grade: next.checkout.grade,
      result: { kind: "stopped", message: cardRegistrationFailureMessage(next.failureMessage), attempt: null },
    };
  }

  const attempt: FirstPaymentAttempt = {
    planId: next.checkout.planId,
    registrationId: next.checkout.registrationId,
    billingKey: next.billingKey,
    idempotencyKey: next.idempotencyKey ?? newIdempotencyKey(),
  };
  // 응답을 받기 전에 화면이 또 새로 열려도 같은 요청으로 확인할 수 있게 먼저 적어 둔다.
  saveCheckout({ ...next.checkout, billingKey: attempt.billingKey, idempotencyKey: attempt.idempotencyKey });
  return { grade: next.checkout.grade, result: await sendFirstPayment(attempt) };
}

/**
 * 결제창에서 돌아왔거나 결과를 받기 전에 화면이 다시 열린 결제를 이어서 처리한다.
 * 이어 갈 것이 없으면 null을 돌려준다. 처리 중에 여러 번 불러도 같은 결과를 돌려준다.
 */
export function resumeSubscriptionCheckout(): Promise<ResumedCheckout | null> {
  resumeRun ??= resume()
    // 예상하지 못한 오류가 나도 화면이 "마무리하는 중"에 머물지 않게 결과로 바꿔 돌려준다.
    .catch((): ResumedCheckout => ({
      grade: null,
      result: {
        kind: "stopped",
        message: "결제를 이어서 처리하지 못했습니다. 구독 상태를 확인한 뒤 다시 시도해 주세요.",
        attempt: null,
      },
    }))
    .finally(() => {
      resumeRun = null;
    });
  return resumeRun;
}
