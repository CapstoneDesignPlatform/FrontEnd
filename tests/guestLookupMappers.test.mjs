import assert from "node:assert/strict";
import test from "node:test";
import { mapGuestAnnouncements } from "../src/api/guestLookupMappers.ts";

// 알림톡·휴대폰 인증 API 명세의 GET /announcements/guest 응답 예시
const serverItem = {
  id: 12, user_id: null, client_info_id: 30,
  announcement_code: "7KQ2MZ9H",
  industry: "CONSTRUCTION", purpose: "ETC",
  business_owner_type: "CORPORATION",
  category: null, current_industry: null, current_industry_detail: null,
  current_license: null, job_type: null, required_license: null,
  capital: 3.0, capital_scale: null,
  diagnosis_reason: "CAPITAL_CHANGE", diagnosis_reason_detail: null,
  status: "ACTIVE", created_at: "2026-12-03T10:00:00",
};

test("서버의 비회원 의뢰 목록을 화면용으로 바꾼다", () => {
  assert.deepEqual(mapGuestAnnouncements([serverItem]), [{
    code: "7KQ2MZ9H",
    title: "건설업 · 기타",
    businessOwnerType: "법인 사업자",
    status: "ACTIVE",
    statusLabel: "입찰 중",
    registeredAt: "2026-12-03",
  }]);
  assert.deepEqual(mapGuestAnnouncements([]), []);
});

test("필요 면허가 있으면 제목에 붙이고, 모르는 코드값은 그대로 보여준다", () => {
  const [item] = mapGuestAnnouncements([{
    ...serverItem,
    industry: "NEW_INDUSTRY",
    purpose: "REQUIRED_LICENSE",
    required_license: "토목공사업",
    business_owner_type: "UNKNOWN_TYPE",
    status: "ON_HOLD",
    created_at: null,
  }]);

  assert.equal(item.title, "NEW_INDUSTRY · 면허 등록 · 토목공사업");
  assert.equal(item.businessOwnerType, "UNKNOWN_TYPE");
  assert.equal(item.statusLabel, "상태 확인 필요");
  assert.equal(item.registeredAt, "");
});

test("목록 순서를 서버가 준 그대로 유지한다", () => {
  const codes = mapGuestAnnouncements([
    { ...serverItem, announcement_code: "B" },
    { ...serverItem, announcement_code: "A" },
  ]).map((item) => item.code);

  assert.deepEqual(codes, ["B", "A"]);
});

test("의뢰 코드가 없는 항목이 있거나 배열이 아니면 쓰지 않는다", () => {
  for (const value of [null, {}, "x", [null], [{ ...serverItem, announcement_code: "" }], [{ industry: "CONSTRUCTION" }]]) {
    assert.throws(() => mapGuestAnnouncements(value), /응답 형식/, JSON.stringify(value));
  }
});
