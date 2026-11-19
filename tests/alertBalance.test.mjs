import assert from "node:assert/strict";
import test from "node:test";
import { applyAlertDelivery, parseAlertUsage } from "../src/app/utils/alertBalance.ts";

const initial = { remainingCount: 8, usedCount: 2, deliveredJobPostIds: [] };

test("알림 발송에 성공하면 잔여 1회를 차감하고 사용 1회를 더한다", () => {
  const { usage, outcome } = applyAlertDelivery(initial, { jobPostId: 1, success: true });

  assert.equal(outcome, "deducted");
  assert.deepEqual(usage, { remainingCount: 7, usedCount: 3, deliveredJobPostIds: [1] });
});

test("알림 발송에 실패하면 횟수를 유지하고, 같은 의뢰를 다시 보내 성공하면 차감한다", () => {
  const failed = applyAlertDelivery(initial, { jobPostId: 1, success: false });

  assert.equal(failed.outcome, "failed");
  assert.deepEqual(failed.usage, initial);

  const retried = applyAlertDelivery(failed.usage, { jobPostId: 1, success: true });

  assert.equal(retried.outcome, "deducted");
  assert.equal(retried.usage.remainingCount, 7);
});

test("같은 의뢰 알림이 두 번 성공 처리돼도 한 번만 차감한다", () => {
  const first = applyAlertDelivery(initial, { jobPostId: 1, success: true });
  const second = applyAlertDelivery(first.usage, { jobPostId: 1, success: true });

  assert.equal(second.outcome, "duplicate");
  assert.deepEqual(second.usage, { remainingCount: 7, usedCount: 3, deliveredJobPostIds: [1] });
});

test("서로 다른 의뢰 알림은 각각 차감한다", () => {
  const first = applyAlertDelivery(initial, { jobPostId: 1, success: true });
  const second = applyAlertDelivery(first.usage, { jobPostId: 2, success: true });

  assert.equal(second.outcome, "deducted");
  assert.deepEqual(second.usage, { remainingCount: 6, usedCount: 4, deliveredJobPostIds: [1, 2] });
});

test("잔여 횟수가 없으면 차감하지 않고 음수로 내려가지 않는다", () => {
  const empty = { remainingCount: 0, usedCount: 10, deliveredJobPostIds: [1] };
  const { usage, outcome } = applyAlertDelivery(empty, { jobPostId: 2, success: true });

  assert.equal(outcome, "no-balance");
  assert.deepEqual(usage, empty);
});

test("입력으로 받은 사용량은 바꾸지 않는다", () => {
  const usage = { remainingCount: 8, usedCount: 2, deliveredJobPostIds: [] };
  applyAlertDelivery(usage, { jobPostId: 1, success: true });

  assert.deepEqual(usage, { remainingCount: 8, usedCount: 2, deliveredJobPostIds: [] });
});

test("이전에 저장된 값은 잔여 횟수를 유지하고 기본 사용 횟수와 빈 의뢰 목록으로 읽는다", () => {
  const saved = { remainingCount: 10, lastAdjustment: { delta: 2, reason: "보상" } };

  assert.deepEqual(parseAlertUsage(saved, 2), { remainingCount: 10, usedCount: 2, deliveredJobPostIds: [] });
});

test("저장된 사용 횟수와 처리된 의뢰 목록을 그대로 읽는다", () => {
  const saved = { remainingCount: 6, usedCount: 4, deliveredJobPostIds: [1, 2] };

  assert.deepEqual(parseAlertUsage(saved, 2), saved);
});

test("잔여 횟수를 읽을 수 없는 저장 값은 사용하지 않는다", () => {
  for (const saved of [null, "8", [], {}, { remainingCount: -1 }, { remainingCount: 1.5 }, { remainingCount: "8" }]) {
    assert.equal(parseAlertUsage(saved, 2), null, JSON.stringify(saved));
  }
});

test("손상된 사용 횟수와 의뢰 목록은 기본값으로 바꾸고 잔여 횟수는 지킨다", () => {
  assert.deepEqual(
    parseAlertUsage({ remainingCount: 7, usedCount: -3, deliveredJobPostIds: [1, "2", 1, null, 3.5, 4] }, 2),
    { remainingCount: 7, usedCount: 2, deliveredJobPostIds: [1, 4] },
  );
  assert.deepEqual(
    parseAlertUsage({ remainingCount: 7, usedCount: 3, deliveredJobPostIds: "1,2" }, 2),
    { remainingCount: 7, usedCount: 3, deliveredJobPostIds: [] },
  );
});
