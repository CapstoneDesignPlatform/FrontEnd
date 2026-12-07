/** 구독료를 내는 등급. 비즈니스는 기본 등급이라 상품이 없다. */
export type PaidGrade = "special" | "premium";
export type MembershipGrade = "business" | PaidGrade;

/** 화면에 적는 등급 이름. */
export const membershipGradeNames: Record<MembershipGrade, string> = {
  business: "비즈니스",
  special: "스페셜",
  premium: "프리미엄",
};

/** 판매 중인 구독 상품(GET /subscription-plans). 금액과 기간은 서버 값을 그대로 쓴다. */
export interface SubscriptionPlan {
  planId: number;
  grade: PaidGrade;
  amount: number;
  periodMonths: number;
}

/** 카드 등록 준비 결과(POST /expert/me/subscription-registration). 15분 동안 유효하다. */
export interface SubscriptionRegistration {
  registrationId: string;
  customerRef: string;
}

/** 구독 결제 1건. 시각은 모두 밀리초 타임스탬프이고, 서버가 주지 않으면 null이다. */
export interface SubscriptionPayment {
  orderId: string;
  grade: MembershipGrade | null;
  amount: number;
  status: string;
  failureCode: string | null;
  paidAt: number | null;
  periodStart: number | null;
  periodEnd: number | null;
}

/** 내 구독(GET /expert/me/subscription). 구독이 없으면 등급만 있고 나머지는 null이다. */
export interface CurrentSubscription {
  membershipGrade: MembershipGrade;
  status: string | null;
  periodStart: number | null;
  periodEnd: number | null;
  nextBillingAt: number | null;
  autoRenew: boolean;
}

export type PaymentOutcome = "paid" | "failed" | "pending";

const formatError = "구독 정보 응답 형식을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown) {
  if (!isRecord(value)) throw new Error(formatError);
  return value;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function positiveInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

function grade(value: unknown): MembershipGrade | null {
  const name = text(value).toLowerCase();
  return name === "business" || name === "special" || name === "premium" ? name : null;
}

/**
 * 서버 일시를 밀리초 타임스탬프로 바꾼다.
 * 서버는 UTC 기준 시각을 "2026-12-04T03:00:00"처럼 시간대 표시 없이 보낸다.
 */
export function parseServerTime(value: unknown): number | null {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:\d{2})?$/.exec(text(value));
  if (!match) return null;
  const time = Date.parse(match[2] ? match[0] : `${match[1]}Z`);
  return Number.isFinite(time) ? time : null;
}

/**
 * 구독 상품 목록. 화면에서 팔 수 없는 항목(원화가 아니거나 금액·기간이 이상하거나 모르는 등급)은 뺀다.
 * 같은 등급이 여러 개면 서버가 먼저 준 것을 쓴다.
 */
export function mapSubscriptionPlans(value: unknown): SubscriptionPlan[] {
  if (!Array.isArray(value)) throw new Error(formatError);

  const plans: SubscriptionPlan[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const planId = positiveInteger(item.plan_id);
    const planGrade = grade(item.grade);
    const amount = positiveInteger(item.amount);
    const periodMonths = positiveInteger(item.period_months);
    if (!planId || !amount || !periodMonths || text(item.currency) !== "KRW") continue;
    if (!planGrade || planGrade === "business" || plans.some((plan) => plan.grade === planGrade)) continue;
    plans.push({ planId, grade: planGrade, amount, periodMonths });
  }
  return plans;
}

export function mapSubscriptionRegistration(value: unknown): SubscriptionRegistration {
  const item = record(value);
  const registrationId = text(item.registration_id);
  const customerRef = text(item.customer_ref);
  if (!registrationId || !customerRef) throw new Error(formatError);
  return { registrationId, customerRef };
}

export function mapSubscriptionPayment(value: unknown): SubscriptionPayment {
  const item = record(value);
  const orderId = text(item.order_id);
  const status = text(item.status);
  const amount = positiveInteger(item.amount);
  if (!orderId || !status || !amount) throw new Error(formatError);
  return {
    orderId,
    grade: grade(item.grade),
    amount,
    status,
    failureCode: text(item.failure_code) || null,
    paidAt: parseServerTime(item.paid_at),
    periodStart: parseServerTime(item.period_start),
    periodEnd: parseServerTime(item.period_end),
  };
}

export function mapSubscriptionPayments(value: unknown): SubscriptionPayment[] {
  if (!Array.isArray(value)) throw new Error(formatError);
  return value.map(mapSubscriptionPayment);
}

export function mapCurrentSubscription(value: unknown): CurrentSubscription {
  const item = record(value);
  const membershipGrade = grade(item.membership_grade);
  if (!membershipGrade) throw new Error(formatError);
  return {
    membershipGrade,
    status: text(item.status) || null,
    periodStart: parseServerTime(item.period_start),
    periodEnd: parseServerTime(item.period_end),
    nextBillingAt: parseServerTime(item.next_billing_at),
    autoRenew: item.auto_renew === true,
  };
}

/** 결제 완료는 PAID일 때만이다. FAILED가 아닌 나머지는 아직 결과를 모르는 상태다. */
export function paymentOutcome(status: string): PaymentOutcome {
  if (status === "PAID") return "paid";
  if (status === "FAILED") return "failed";
  return "pending";
}

/** 결제 상태를 화면 표기로 바꾼다. */
export function paymentStatusLabel(status: string): string {
  const outcome = paymentOutcome(status);
  if (outcome === "paid") return "결제 완료";
  return outcome === "failed" ? "결제 실패" : "확인 중";
}

/**
 * 화면에 보여줄 구독 상태.
 * active: 구독 중 / checking: 첫 결제를 보냈지만 결과가 아직 정해지지 않음 / none: 구독료를 내는 구독이 없음.
 * 카드 등록만 시작하고 결제하지 않은 상태(REGISTERING)는 아직 구독이 없는 것으로 본다.
 */
export type SubscriptionState = "active" | "checking" | "none";

export function subscriptionState(current: CurrentSubscription): SubscriptionState {
  if (current.status === "ACTIVE" && current.membershipGrade !== "business") return "active";
  return current.status === "PENDING_PAYMENT" ? "checking" : "none";
}

/** 결제 내역 한 쪽의 건수. 서버는 20건씩 주고 전체 건수는 알려주지 않는다. */
export const PAYMENTS_PAGE_SIZE = 20;

/** 받은 쪽이 꽉 찼으면 다음 쪽이 더 있을 수 있다. */
export function hasMorePayments(page: SubscriptionPayment[]): boolean {
  return page.length >= PAYMENTS_PAGE_SIZE;
}

/** 다음 쪽을 이어 붙인다. 그 사이 새 결제가 생겨 한 칸씩 밀려 다시 온 주문은 한 번만 남긴다. */
export function appendPayments(current: SubscriptionPayment[], next: SubscriptionPayment[]): SubscriptionPayment[] {
  const seen = new Set(current.map((payment) => payment.orderId));
  return [...current, ...next.filter((payment) => !seen.has(payment.orderId))];
}

/** 실패한 결제의 안내 문구. */
export function paymentFailureMessage(failureCode: string | null): string {
  if (failureCode === "REGISTRATION_DECLINED") {
    return "카드 등록을 확인하지 못해 결제하지 않았습니다. 카드를 확인하고 다시 시도해 주세요.";
  }
  if (failureCode === "PAYMENT_DECLINED") {
    return "카드사에서 결제를 승인하지 않았습니다. 카드를 확인하거나 다른 카드로 다시 시도해 주세요.";
  }
  return "결제에 실패했습니다. 다시 시도해 주세요.";
}

/**
 * 첫 결제 요청이 오류로 끝났을 때, 같은 요청(같은 키·같은 본문)을 다시 보내도 되는 경우인지.
 * 응답을 받지 못했거나 서버가 결과를 확인하지 못한 경우에는 결제가 이미 됐을 수 있으므로
 * 새 결제를 시작하지 않고 같은 요청으로 다시 확인해야 한다.
 */
export function shouldResendFirstPayment(status: number, code: string | undefined): boolean {
  if (status === 0) return true;
  if (code === "SUBSCRIPTION_CONCURRENT_REQUEST" || code === "SUBSCRIPTION_PROCESSING_UNAVAILABLE") return true;
  return status >= 500 && code !== "SUBSCRIPTION_PROVIDER_UNAVAILABLE";
}
