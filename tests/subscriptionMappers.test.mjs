import assert from "node:assert/strict";
import test from "node:test";
import {
  PAYMENTS_PAGE_SIZE,
  appendPayments,
  hasMorePayments,
  mapCurrentSubscription,
  mapSubscriptionPayment,
  mapSubscriptionPlans,
  mapSubscriptionRegistration,
  membershipGradeNames,
  parseServerTime,
  paymentFailureMessage,
  paymentOutcome,
  paymentStatusLabel,
  shouldResendFirstPayment,
  subscriptionState,
} from "../src/api/subscriptionMappers.ts";

test("서버 일시는 시간대 표시가 없어도 UTC로 읽는다", () => {
  assert.equal(parseServerTime("2026-12-04T03:00:00"), Date.UTC(2026, 11, 4, 3, 0, 0));
  assert.equal(parseServerTime("2026-12-04T03:00:00Z"), Date.UTC(2026, 11, 4, 3, 0, 0));
  assert.equal(parseServerTime("2026-12-04T12:00:00+09:00"), Date.UTC(2026, 11, 4, 3, 0, 0));
  assert.equal(parseServerTime("2026-12-04T03:02:00.123456"), Date.UTC(2026, 11, 4, 3, 2, 0, 123));
});

test("읽을 수 없는 일시는 null이다", () => {
  for (const value of [null, undefined, "", "2026-12-04", "내일", 1764817200000]) {
    assert.equal(parseServerTime(value), null);
  }
});

test("구독 상품은 서버가 준 금액과 기간을 그대로 쓴다", () => {
  const plans = mapSubscriptionPlans([
    { plan_id: 1, grade: "SPECIAL", version: 1, amount: 220000, currency: "KRW", period_months: 1 },
    { plan_id: 2, grade: "PREMIUM", version: 3, amount: 330000.0, currency: "KRW", period_months: 3 },
  ]);
  assert.deepEqual(plans, [
    { planId: 1, grade: "special", amount: 220000, periodMonths: 1 },
    { planId: 2, grade: "premium", amount: 330000, periodMonths: 3 },
  ]);
});

test("팔 수 없는 구독 상품은 목록에서 뺀다", () => {
  const valid = { plan_id: 1, grade: "SPECIAL", amount: 220000, currency: "KRW", period_months: 1 };
  const plans = mapSubscriptionPlans([
    { ...valid, plan_id: 2, currency: "USD" },
    { ...valid, plan_id: 3, amount: 0 },
    { ...valid, plan_id: 4, amount: 1000.5 },
    { ...valid, plan_id: 5, period_months: 0 },
    { ...valid, plan_id: 6, grade: "BUSINESS" },
    { ...valid, plan_id: 7, grade: "GOLD" },
    { ...valid, plan_id: "8" },
    null,
    valid,
    { ...valid, plan_id: 9 },
  ]);
  assert.deepEqual(plans, [{ planId: 1, grade: "special", amount: 220000, periodMonths: 1 }]);
  assert.deepEqual(mapSubscriptionPlans([]), []);
  assert.throws(() => mapSubscriptionPlans({ plans: [] }));
});

test("카드 등록 준비 응답에서 등록 번호와 고객 참조값을 읽는다", () => {
  assert.deepEqual(
    mapSubscriptionRegistration({
      registration_id: "b015cc1a-e57c-4e30-8a77-36166057fe4f",
      customer_ref: "sub_11b91d40",
      provider: "PORTONE_V2",
      expires_at: "2026-12-04T03:15:00",
    }),
    { registrationId: "b015cc1a-e57c-4e30-8a77-36166057fe4f", customerRef: "sub_11b91d40" },
  );
  assert.throws(() => mapSubscriptionRegistration({ registration_id: "abc" }));
  assert.throws(() => mapSubscriptionRegistration(null));
});

test("결제 응답을 읽는다", () => {
  const payment = mapSubscriptionPayment({
    order_id: "sub_f6a3917c",
    subscription_id: 42,
    grade: "SPECIAL",
    plan_version: 1,
    amount: 220000,
    currency: "KRW",
    status: "PAID",
    failure_code: null,
    paid_at: "2026-12-04T03:02:00",
    period_start: "2026-12-04T03:02:00",
    period_end: "2027-01-04T03:02:00",
  });
  assert.deepEqual(payment, {
    orderId: "sub_f6a3917c",
    grade: "special",
    amount: 220000,
    status: "PAID",
    failureCode: null,
    paidAt: Date.UTC(2026, 11, 4, 3, 2),
    periodStart: Date.UTC(2026, 11, 4, 3, 2),
    periodEnd: Date.UTC(2027, 0, 4, 3, 2),
  });
});

test("결과가 정해지지 않은 결제는 시각이 비어 있어도 읽는다", () => {
  const payment = mapSubscriptionPayment({
    order_id: "sub_1", grade: "PREMIUM", amount: 330000, status: "UNKNOWN",
    failure_code: "PAYMENT_RESULT_UNKNOWN", paid_at: null, period_start: null, period_end: null,
  });
  assert.equal(payment.failureCode, "PAYMENT_RESULT_UNKNOWN");
  assert.equal(payment.paidAt, null);
  assert.throws(() => mapSubscriptionPayment({ grade: "PREMIUM", amount: 330000, status: "PAID" }));
  assert.throws(() => mapSubscriptionPayment({ order_id: "sub_1", amount: 330000 }));
});

test("구독이 없으면 등급만 있고 나머지는 비어 있다", () => {
  assert.deepEqual(
    mapCurrentSubscription({
      membership_grade: "BUSINESS", subscription_id: null, status: null,
      period_start: null, period_end: null, next_billing_at: null, auto_renew: false,
    }),
    { membershipGrade: "business", status: null, periodStart: null, periodEnd: null, nextBillingAt: null, autoRenew: false },
  );
});

test("구독 중이면 기간과 다음 결제 예정일을 읽는다", () => {
  const current = mapCurrentSubscription({
    membership_grade: "SPECIAL", subscription_id: 42, status: "ACTIVE",
    period_start: "2026-12-04T03:02:00", period_end: "2027-01-04T03:02:00",
    next_billing_at: "2027-01-04T03:02:00", auto_renew: true,
  });
  assert.equal(current.membershipGrade, "special");
  assert.equal(current.status, "ACTIVE");
  assert.equal(current.nextBillingAt, Date.UTC(2027, 0, 4, 3, 2));
  assert.equal(current.autoRenew, true);
  assert.throws(() => mapCurrentSubscription({ membership_grade: "GOLD" }));
});

test("결제 완료는 PAID일 때만이다", () => {
  assert.equal(paymentOutcome("PAID"), "paid");
  assert.equal(paymentOutcome("FAILED"), "failed");
  for (const status of ["REGISTERING", "READY", "PROCESSING", "UNKNOWN", "", "paid"]) {
    assert.equal(paymentOutcome(status), "pending");
  }
});

test("실패 사유에 맞는 안내를 고른다", () => {
  assert.match(paymentFailureMessage("PAYMENT_DECLINED"), /카드사/);
  assert.match(paymentFailureMessage("REGISTRATION_DECLINED"), /카드 등록/);
  assert.match(paymentFailureMessage(null), /결제에 실패/);
});

test("결제가 이미 됐을 수 있는 오류는 같은 요청을 다시 보낸다", () => {
  assert.equal(shouldResendFirstPayment(0, undefined), true);
  assert.equal(shouldResendFirstPayment(409, "SUBSCRIPTION_CONCURRENT_REQUEST"), true);
  assert.equal(shouldResendFirstPayment(503, "SUBSCRIPTION_PROCESSING_UNAVAILABLE"), true);
  assert.equal(shouldResendFirstPayment(502, undefined), true);
});

test("결제가 시작되지 않은 오류는 처음부터 다시 진행한다", () => {
  assert.equal(shouldResendFirstPayment(503, "SUBSCRIPTION_PROVIDER_UNAVAILABLE"), false);
  assert.equal(shouldResendFirstPayment(409, "SUBSCRIPTION_REGISTRATION_EXPIRED"), false);
  assert.equal(shouldResendFirstPayment(409, "SUBSCRIPTION_IDEMPOTENCY_CONFLICT"), false);
  assert.equal(shouldResendFirstPayment(400, undefined), false);
  assert.equal(shouldResendFirstPayment(401, undefined), false);
});

test("등급 이름과 결제 상태를 화면 표기로 바꾼다", () => {
  assert.deepEqual(membershipGradeNames, { business: "비즈니스", special: "스페셜", premium: "프리미엄" });
  assert.equal(paymentStatusLabel("PAID"), "결제 완료");
  assert.equal(paymentStatusLabel("FAILED"), "결제 실패");
  for (const status of ["REGISTERING", "READY", "PROCESSING", "UNKNOWN"]) {
    assert.equal(paymentStatusLabel(status), "확인 중");
  }
});

test("구독 중인지는 상태와 등급으로 판단한다", () => {
  const current = {
    membershipGrade: "special", status: "ACTIVE", periodStart: 1, periodEnd: 2, nextBillingAt: 2, autoRenew: true,
  };
  assert.equal(subscriptionState(current), "active");
  assert.equal(subscriptionState({ ...current, autoRenew: false, nextBillingAt: null }), "active");
  // 첫 결제를 보냈지만 결과가 아직 없다.
  assert.equal(subscriptionState({ ...current, membershipGrade: "business", status: "PENDING_PAYMENT" }), "checking");
  // 카드 등록만 시작했거나 구독이 없으면 아직 구독 전이다.
  for (const status of ["REGISTERING", "FAILED", "EXPIRED", null]) {
    assert.equal(subscriptionState({ ...current, membershipGrade: "business", status }), "none");
  }
  // 등급이 비즈니스면 구독 중으로 보지 않는다.
  assert.equal(subscriptionState({ ...current, membershipGrade: "business" }), "none");
});

test("결제 내역은 20건이 꽉 찼을 때만 다음 쪽이 있다고 본다", () => {
  const payments = (count, from = 0) =>
    Array.from({ length: count }, (_, index) => ({
      orderId: `sub_${from + index}`, grade: "special", amount: 220000, status: "PAID",
      failureCode: null, paidAt: 1, periodStart: 1, periodEnd: 2,
    }));

  assert.equal(PAYMENTS_PAGE_SIZE, 20);
  assert.equal(hasMorePayments(payments(20)), true);
  assert.equal(hasMorePayments(payments(19)), false);
  assert.equal(hasMorePayments([]), false);
});

test("다음 쪽을 이어 붙일 때 겹친 주문은 한 번만 남긴다", () => {
  const payment = (orderId) => ({
    orderId, grade: "special", amount: 220000, status: "PAID", failureCode: null, paidAt: 1, periodStart: 1, periodEnd: 2,
  });
  const first = [payment("c"), payment("b")];

  assert.deepEqual(appendPayments(first, [payment("b"), payment("a")]).map((item) => item.orderId), ["c", "b", "a"]);
  assert.deepEqual(appendPayments([], first), first);
  assert.deepEqual(appendPayments(first, []), first);
  // 입력값은 바꾸지 않는다.
  assert.equal(first.length, 2);
});
