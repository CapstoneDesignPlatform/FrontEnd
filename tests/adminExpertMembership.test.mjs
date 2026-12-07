import assert from "node:assert/strict";
import test from "node:test";
import { mapExpertMembershipPage } from "../src/app/utils/adminExpertMembership.ts";

const expert = {
  userId: 12,
  expertProfileId: 7,
  name: "김전문",
  email: "expert@example.com",
  phone: "010-1234-5678",
  expertField: "건설",
  verificationStatus: "APPROVED",
  createdAt: "2026-11-01T03:00:00",
  businessName: "케이안전진단",
  representativeName: "김대표",
  businessNumber: "123-45-67890",
  membershipGrade: "SPECIAL",
};

test("관리자 전문가 목록에서 회원등급을 읽는다", () => {
  const page = mapExpertMembershipPage({
    success: true,
    message: "전문가 목록 조회에 성공했습니다.",
    data: { content: [expert], number: 1, totalPages: 3, totalElements: 41 },
  });

  assert.deepEqual(page, {
    rows: [{
      userId: 12,
      memberNumber: "EX-000012",
      name: "김전문",
      businessName: "케이안전진단",
      representativeName: "김대표",
      phone: "010-1234-5678",
      businessNumber: "123-45-67890",
      email: "expert@example.com",
      grade: "special",
      approved: true,
    }],
    page: 1,
    totalPages: 3,
    totalCount: 41,
  });
});

test("쪽 정보가 page 안에 따로 있어도 읽는다", () => {
  const page = mapExpertMembershipPage({
    data: { content: [expert], page: { size: 20, number: 2, totalElements: 45, totalPages: 3 } },
  });
  assert.equal(page.page, 2);
  assert.equal(page.totalPages, 3);
  assert.equal(page.totalCount, 45);
});

test("서버가 주지 않은 값은 비워 두고 등급은 null로 둔다", () => {
  // 등급과 사업자 정보가 추가되기 전의 응답.
  const page = mapExpertMembershipPage({
    data: { content: [{ userId: 3, email: "old@example.com", verificationStatus: "PENDING" }] },
  });
  assert.deepEqual(page.rows, [{
    userId: 3,
    memberNumber: "EX-000003",
    name: "",
    businessName: "",
    representativeName: "",
    phone: "",
    businessNumber: "",
    email: "old@example.com",
    grade: null,
    approved: false,
  }]);
  assert.equal(page.page, 0);
  assert.equal(page.totalPages, 1);
  assert.equal(page.totalCount, 1);
});

test("모르는 등급은 null이고 회원 번호가 없는 항목은 뺀다", () => {
  const page = mapExpertMembershipPage({
    data: {
      content: [
        { ...expert, membershipGrade: "GOLD" },
        { ...expert, userId: "13" },
        { ...expert, userId: 0 },
        null,
        { ...expert, userId: 14, membershipGrade: "premium" },
      ],
    },
  });
  assert.deepEqual(page.rows.map((row) => [row.userId, row.grade]), [[12, null], [14, "premium"]]);
});

test("목록이 비어 있어도 한 쪽으로 본다", () => {
  assert.deepEqual(
    mapExpertMembershipPage({ data: { content: [], number: 0, totalPages: 0, totalElements: 0 } }),
    { rows: [], page: 0, totalPages: 1, totalCount: 0 },
  );
});

test("서버가 전체 목록을 한 번에 보내면 화면에서 쪽을 나눈다", () => {
  // 지금 서버의 응답. data가 쪽 정보 없는 목록이다.
  const data = Array.from({ length: 45 }, (_, index) => ({ ...expert, userId: index + 1 }));
  const response = { success: true, message: "전문가 목록 조회에 성공했습니다.", data };

  const first = mapExpertMembershipPage(response, 0, 20);
  assert.equal(first.rows.length, 20);
  assert.deepEqual([first.rows[0].userId, first.rows[19].userId], [1, 20]);
  assert.deepEqual([first.page, first.totalPages, first.totalCount], [0, 3, 45]);

  const last = mapExpertMembershipPage(response, 2, 20);
  assert.deepEqual(last.rows.map((row) => row.userId), [41, 42, 43, 44, 45]);
  assert.deepEqual([last.page, last.totalPages, last.totalCount], [2, 3, 45]);

  // 쪽 번호를 주지 않으면 첫 쪽이다.
  assert.equal(mapExpertMembershipPage(response).rows[0].userId, 1);
});

test("전체 목록에서 범위를 벗어난 쪽은 마지막 쪽으로 돌린다", () => {
  const data = Array.from({ length: 21 }, (_, index) => ({ ...expert, userId: index + 1 }));
  const page = mapExpertMembershipPage({ data }, 9, 20);
  assert.deepEqual(page.rows.map((row) => row.userId), [21]);
  assert.deepEqual([page.page, page.totalPages], [1, 2]);

  for (const wrong of [-1, 1.5, Number.NaN]) {
    assert.equal(mapExpertMembershipPage({ data }, wrong, 20).page, 0);
  }
});

test("전체 목록이 비어 있으면 빈 한 쪽이다", () => {
  assert.deepEqual(
    mapExpertMembershipPage({ success: true, message: "전문가 목록 조회에 성공했습니다.", data: [] }, 0, 20),
    { rows: [], page: 0, totalPages: 1, totalCount: 0 },
  );
});

test("전체 목록에서도 회원 번호가 없는 항목은 빼고 센다", () => {
  const page = mapExpertMembershipPage({
    data: [{ ...expert, userId: 0 }, null, "text", { ...expert, userId: 14, membershipGrade: "PREMIUM" }],
  }, 0, 20);
  assert.deepEqual(page.rows.map((row) => [row.userId, row.grade]), [[14, "premium"]]);
  assert.equal(page.totalCount, 1);
});

test("목록이 아닌 응답은 오류로 알린다", () => {
  for (const value of [null, "text", [], { data: null }, { data: { content: "none" } }, { success: false, message: "권한 없음" }]) {
    assert.throws(() => mapExpertMembershipPage(value), /응답 형식/);
  }
});
