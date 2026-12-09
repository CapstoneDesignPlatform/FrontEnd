import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBusinessVerificationRequest,
  businessVerificationHttpError,
  describeBusinessVerification,
} from "../src/api/businessVerificationPresentation.ts";

const base = {
  execution_id: "synthetic-execution",
  execution_status: "SUCCEEDED",
  kind: "VALIDATE",
  authenticity: "MATCH",
  business_state: "ACTIVE",
  failure: "NONE",
  validity: "CURRENT",
  file_id: 7,
  ocr_revision: 3,
  input_revision: 4,
  status_lookup_performed: false,
  requested_at: "2026-12-10T00:00:00",
  completed_at: "2026-12-10T00:00:01",
};

test("NTS request is bound to server file, OCR revision, input revision, and selected operation", () => {
  assert.deepEqual(buildBusinessVerificationRequest({ id: 9, file_id: 7, input_revision: 4, ocr_revision: 3 }, "VALIDATE"), {
    kind: "VALIDATE", file_id: 7, ocr_revision: 3, input_revision: 4,
  });
  assert.equal(buildBusinessVerificationRequest({ id: 9, file_id: 7, input_revision: 4, ocr_revision: 3 }, "STATUS").kind, "STATUS");
});

test("MATCH and NOT_CONFIRMED are explained without claiming document authenticity", () => {
  assert.match(describeBusinessVerification(base), /일치했습니다/);
  assert.match(describeBusinessVerification(base), /위·변조를 판정한 결과는 아닙니다/);
  const mismatch = describeBusinessVerification({ ...base, authenticity: "NOT_CONFIRMED" });
  assert.match(mismatch, /확인되지 않았습니다/);
  assert.match(mismatch, /위·변조 확정 판정은 아닙니다/);
});

test("STATUS results distinguish active, suspended, closed, and missing registration", () => {
  for (const [business_state, message] of [
    ["ACTIVE", "계속사업자"], ["SUSPENDED", "휴업자"], ["CLOSED", "폐업자"],
    ["NOT_FOUND_OR_DELETED", "등록되지 않았거나 말소"],
  ]) {
    assert.match(describeBusinessVerification({ ...base, kind: "STATUS", authenticity: "NOT_REQUESTED", business_state }), new RegExp(message));
  }
});

test("provider disabled, timeout, quota, and stale revisions have distinct user guidance", () => {
  assert.match(describeBusinessVerification({ ...base, authenticity: "UNAVAILABLE", failure: "DISABLED" }), /비활성화/);
  assert.match(describeBusinessVerification({ ...base, authenticity: "UNAVAILABLE", failure: "TIMEOUT" }), /시간이 초과/);
  assert.match(describeBusinessVerification({ ...base, authenticity: "UNAVAILABLE", failure: "RATE_LIMIT" }), /한도/);
  assert.match(describeBusinessVerification({ ...base, validity: "STALE" }), /최신 상태가 아닙니다/);
});

test("HTTP authorization, missing record, stale conflict, and unavailable provider errors are distinct", () => {
  assert.match(businessVerificationHttpError({ status: 401 }), /로그인이 만료/);
  assert.match(businessVerificationHttpError({ status: 403 }), /본인 전문가/);
  assert.match(businessVerificationHttpError({ status: 404 }), /찾을 수 없습니다/);
  assert.match(businessVerificationHttpError({ status: 409 }), /revision이 변경/);
  assert.match(businessVerificationHttpError({ status: 503 }), /사용할 수 없습니다/);
});
