import test from "node:test";
import assert from "node:assert/strict";
import { presentAdminNtsVerification } from "../src/api/admin/ntsVerificationPresentation.ts";

const result = {
  executionStatus: "SUCCEEDED",
  kind: "VALIDATE",
  authenticity: "MATCH",
  businessState: "ACTIVE",
  failure: "NONE",
  validity: "CURRENT",
  fileId: 8,
  ocrRevision: 2,
  inputRevision: 3,
  statusLookupPerformed: false,
  requestedAt: "2026-12-10T10:00:00",
  completedAt: "2026-12-10T10:00:01",
};

test("admin NTS presentation distinguishes the operation and persisted success semantics", () => {
  const view = presentAdminNtsVerification(result);
  assert.equal(view.operation, "사업자등록정보 일치 확인");
  assert.equal(view.authenticity, "입력 정보 확인됨");
  assert.equal(view.businessState, "계속사업자");
  assert.equal(view.validity, "현재 제출 정보와 일치");
  assert.equal(view.failure, null);
});

test("admin NTS presentation retains stale, unavailable, and provider failure signals", () => {
  const view = presentAdminNtsVerification({ ...result, kind: "STATUS", authenticity: "UNAVAILABLE",
    businessState: "UNKNOWN", failure: "TIMEOUT", validity: "STALE" });
  assert.equal(view.operation, "사업자등록 상태 조회");
  assert.equal(view.authenticity, "정보 확인 불가");
  assert.equal(view.validity, "이전 정보 기준 · 재검토 필요");
  assert.equal(view.failure, "TIMEOUT");
});
