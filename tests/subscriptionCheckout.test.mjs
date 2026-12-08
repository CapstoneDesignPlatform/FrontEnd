import assert from "node:assert/strict";
import test from "node:test";
import {
  CHECKOUT_MAX_AGE_MS,
  hasCardWindowParams,
  parseSavedCheckout,
  planCheckoutResume,
  readCardWindowReturn,
  stripCardWindowParams,
} from "../src/app/utils/subscriptionCheckout.ts";

const now = Date.UTC(2026, 11, 5, 3, 0, 0);
const registration = { planId: 2, grade: "premium", registrationId: "b015cc1a-e57c-4e30-8a77-36166057fe4f", savedAt: now - 60_000 };
const attempt = { ...registration, billingKey: "billing-key-abc", idempotencyKey: "9f1c2b7e-0000-4000-8000-aaaaaaaaaaaa" };

test("저장해 둔 결제 진행 상황을 읽는다", () => {
  assert.deepEqual(parseSavedCheckout({ ...registration, extra: true }, now), registration);
  assert.deepEqual(parseSavedCheckout(attempt, now), attempt);
});

test("형식이 맞지 않는 진행 상황은 쓰지 않는다", () => {
  for (const saved of [
    null,
    "checkout",
    {},
    { ...registration, planId: 0 },
    { ...registration, planId: "2" },
    { ...registration, grade: "business" },
    { ...registration, grade: "PREMIUM" },
    { ...registration, registrationId: "" },
    { ...registration, registrationId: "x".repeat(65) },
    { ...registration, savedAt: "어제" },
    // 빌링키와 요청 키는 둘 다 있거나 둘 다 없어야 한다.
    { ...attempt, idempotencyKey: undefined },
    { ...attempt, billingKey: undefined },
    { ...attempt, billingKey: "" },
    { ...attempt, idempotencyKey: "띄어 쓴 키" },
    { ...attempt, idempotencyKey: "k".repeat(129) },
  ]) {
    assert.equal(parseSavedCheckout(saved, now), null, JSON.stringify(saved));
  }
});

test("오래된 진행 상황은 쓰지 않는다", () => {
  assert.notEqual(parseSavedCheckout({ ...registration, savedAt: now - CHECKOUT_MAX_AGE_MS }, now), null);
  assert.equal(parseSavedCheckout({ ...registration, savedAt: now - CHECKOUT_MAX_AGE_MS - 1 }, now), null);
  // 시계가 조금 어긋난 것은 봐주고, 한참 뒤 시각은 버린다.
  assert.notEqual(parseSavedCheckout({ ...registration, savedAt: now + 30_000 }, now), null);
  assert.equal(parseSavedCheckout({ ...registration, savedAt: now + 10 * 60_000 }, now), null);
});

test("결제창에서 돌아온 주소에서 빌링키를 읽는다", () => {
  assert.deepEqual(readCardWindowReturn("?billingKey=billing-key-abc&transactionType=ISSUE_BILLING_KEY"), {
    billingKey: "billing-key-abc", failureMessage: null,
  });
  assert.deepEqual(readCardWindowReturn("?billing_key=billing-key-abc"), { billingKey: "billing-key-abc", failureMessage: null });
});

test("오류 코드가 있으면 카드 등록 실패로 읽는다", () => {
  assert.deepEqual(
    readCardWindowReturn(`?code=FAILURE_TYPE_PG&message=${encodeURIComponent("카드 번호가 올바르지 않습니다")}`),
    { billingKey: null, failureMessage: "카드 번호가 올바르지 않습니다" },
  );
  assert.deepEqual(readCardWindowReturn("?code=USER_CANCEL"), { billingKey: null, failureMessage: null });
  assert.deepEqual(readCardWindowReturn(`?code=X&pgMessage=${encodeURIComponent("한도 초과")}`), {
    billingKey: null, failureMessage: "한도 초과",
  });
  // 오류 코드와 빌링키가 같이 와도 실패다.
  assert.equal(readCardWindowReturn("?code=X&billingKey=abc").billingKey, null);
  // 수동 승인용 값은 서버가 처리하지 않는다.
  assert.deepEqual(readCardWindowReturn("?billingKey=NEEDS_CONFIRMATION"), { billingKey: null, failureMessage: null });
});

test("결제창에서 돌아온 주소가 아니면 결과가 없다", () => {
  for (const search of ["", "?", "?status=APPROVED", "?billingKey=", "?code=%20", "?message=hello"]) {
    assert.equal(readCardWindowReturn(search), null, search);
  }
});

test("주소에서 결제창이 붙인 값만 지운다", () => {
  assert.equal(stripCardWindowParams("?billingKey=abc&transactionType=ISSUE_BILLING_KEY"), "");
  assert.equal(stripCardWindowParams("?status=APPROVED&billing_key=abc&code=X&message=m&pgCode=1&pgMessage=m"), "?status=APPROVED");
  assert.equal(stripCardWindowParams("?status=APPROVED"), "?status=APPROVED");
  assert.equal(stripCardWindowParams(""), "");
});

test("결제창이 붙인 값이 있는 주소인지 구분한다", () => {
  for (const search of ["?billingKey=abc", "?status=APPROVED&code=X", "?transactionType=ISSUE_BILLING_KEY", "?message="]) {
    assert.equal(hasCardWindowParams(search), true, search);
  }
  for (const search of ["", "?", "?status=APPROVED"]) {
    assert.equal(hasCardWindowParams(search), false, search);
  }
});

test("진행 상황이 없으면 이어 갈 것이 없다", () => {
  assert.deepEqual(planCheckoutResume(null, null), { kind: "none" });
  // 결제창에서 돌아왔는데 어떤 결제였는지 모른다.
  assert.deepEqual(planCheckoutResume(null, { billingKey: "abc", failureMessage: null }), { kind: "lost" });
});

test("결제창에서 카드 등록을 마치고 돌아오면 새 결제 요청을 보낸다", () => {
  assert.deepEqual(planCheckoutResume(registration, { billingKey: "billing-key-abc", failureMessage: null }), {
    kind: "pay", checkout: registration, billingKey: "billing-key-abc", idempotencyKey: null,
  });
});

test("결제창에서 실패하고 돌아오면 사유와 함께 알려준다", () => {
  assert.deepEqual(planCheckoutResume(registration, { billingKey: null, failureMessage: "한도 초과" }), {
    kind: "card-failed", checkout: registration, failureMessage: "한도 초과",
  });
});

test("카드 등록만 시작하고 결과 없이 돌아오면 기록만 지운다", () => {
  assert.deepEqual(planCheckoutResume(registration, null), { kind: "abandoned" });
});

test("이미 결제를 요청한 건은 같은 키로 다시 확인한다", () => {
  const expected = { kind: "pay", checkout: attempt, billingKey: attempt.billingKey, idempotencyKey: attempt.idempotencyKey };
  assert.deepEqual(planCheckoutResume(attempt, null), expected);
  // 주소에 다른 값이 붙어 있어도 이미 보낸 요청을 따른다.
  assert.deepEqual(planCheckoutResume(attempt, { billingKey: "other", failureMessage: null }), expected);
  assert.deepEqual(planCheckoutResume(attempt, { billingKey: null, failureMessage: "실패" }), expected);
});
