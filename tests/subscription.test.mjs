import assert from "node:assert/strict";
import test from "node:test";
import { addMonths, formatDate, formatWon, parseSubscriptionReceipt } from "../src/app/utils/subscription.ts";

const at = (year, month, day, hour = 10) => new Date(year, month - 1, day, hour).getTime();

test("개월 수를 더하면 같은 날짜, 같은 시각이 된다", () => {
  assert.equal(addMonths(at(2026, 11, 23, 14), 1), at(2026, 12, 23, 14));
  assert.equal(addMonths(at(2026, 12, 15), 1), at(2027, 1, 15));
  assert.equal(addMonths(at(2026, 3, 10), 12), at(2027, 3, 10));
});

test("같은 날짜가 없는 달은 그 달의 마지막 날로 맞춘다", () => {
  assert.equal(addMonths(at(2027, 1, 31), 1), at(2027, 2, 28));
  assert.equal(addMonths(at(2028, 1, 31), 1), at(2028, 2, 29));
  assert.equal(addMonths(at(2026, 8, 31), 1), at(2026, 9, 30));
  assert.equal(addMonths(at(2026, 10, 31), 4), at(2027, 2, 28));
});

test("날짜와 금액을 화면 표기로 바꾼다", () => {
  assert.equal(formatDate(at(2026, 1, 5)), "2026.01.05");
  assert.equal(formatDate(at(2026, 12, 23)), "2026.12.23");
  assert.equal(formatWon(220000), "220,000원");
});

test("저장된 구독 영수증을 읽고, 형식이 맞지 않으면 쓰지 않는다", () => {
  const receipt = { orderId: "SUB-1", amount: 220000, paidAt: 10, periodStart: 10, periodEnd: 20 };

  assert.deepEqual(parseSubscriptionReceipt({ ...receipt, extra: true }), receipt);
  for (const saved of [
    null,
    "SUB-1",
    {},
    { ...receipt, orderId: "" },
    { ...receipt, amount: 0 },
    { ...receipt, amount: "220000" },
    { ...receipt, paidAt: "10" },
    { ...receipt, periodEnd: 10 },
  ]) {
    assert.equal(parseSubscriptionReceipt(saved), null, JSON.stringify(saved));
  }
});
