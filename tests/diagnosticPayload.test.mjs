import test from "node:test";
import assert from "node:assert/strict";
import { buildNonConstructionAnnouncementPayload as build, attachClientFiles } from "../src/app/pages/client/createProject/announcementPayload.ts";
import { mapGuestAnnouncements } from "../src/api/guestLookupMappers.ts";

const base = {
  businessStatus: "corporation", hasExistingBusiness: false, financial: { capital: 1.23, capitalScale: 3 },
  registrationStatus: "yes", note: " 참고 ", category: "ADD", currentStatus: "NON_CONSTRUCTION_RELATED",
  currentDetail: " 기타업 ", fireType: "general", fireFields: ["mechanical", "electrical"],
  pharmaceuticalTarget: "pharmaceutical-wholesaler", forestryFields: ["forest-trail", "urban-forest"],
  heritageSector: "woodwork", target: "직접 입력",
};
const make = (industry, purpose, extra = {}) => build({ ...base, industry, purpose, ...extra });
const startup = { businessStatus: "startup" };

test("전기공사 목적별 추가 내용과 창업 자동 등록", () => {
  for (const [key, code] of Object.entries({ license: "NEW_REGISTRATION", periodic: "REGISTRATION_STANDARD_REPORT", survey: "SURVEY_RESPONSE", transfer: "BUSINESS_TRANSFER" })) {
    assert.deepEqual(make("electrical", key), {
      industry: "ELECTRICAL", businessOwnerType: "CORPORATION", purpose: code, capital: 1.23, capitalScale: 3,
      electrical: { operatingBusiness: false, otherPurpose: "참고" },
    });
  }
  assert.deepEqual(make("electrical", "survey", startup), {
    industry: "ELECTRICAL", businessOwnerType: "STARTUP", capital: 1.23,
    purpose: "NEW_REGISTRATION", electrical: { additionalRequest: "참고" },
  });
  assert.throws(() => make("electrical", "license", { hasExistingBusiness: null }));
});

test("정보통신 등록 보유 시에만 목적 필수", () => {
  assert.throws(() => make("information", ""));
  assert.equal(make("information", "other").purpose, "ETC");
  assert.equal(make("information", "transfer").purpose, "ACQUISITION_TRANSFER");
  for (const registrationStatus of ["no", "unsure"]) {
    const payload = make("information", "merger", { ...startup, registrationStatus });
    assert.ok(!("purpose" in payload));
    assert.deepEqual(payload.informationCommunication, { registrationStatus: registrationStatus === "no" ? "NO" : "UNKNOWN" });
  }
  assert.equal(mapGuestAnnouncements([{ industry: "INFORMATION_COMMUNICATION", announcement_code: "A" }])[0].title, "정보통신공사업 진단");
});

test("소방 일반 복수 분야와 실태조사 등록 제한", () => {
  for (const businessStatus of ["corporation", "individual", "startup"]) {
    assert.throws(() => make("fire", "survey", { registrationStatus: "no", businessStatus }));
    assert.deepEqual(make("fire", "survey", { registrationStatus: "unsure", businessStatus }).fireFighting, {
      registrationStatus: "UNKNOWN", contractorType: "GENERAL", fields: ["MECHANICAL", "ELECTRICAL"],
    });
  }
  assert.throws(() => make("fire", "transfer", { fireFields: [] }));
  assert.deepEqual(make("fire", "change", { fireType: "specialty" }).fireFighting,
    { registrationStatus: "YES", contractorType: "SPECIALIZED", otherPurpose: "참고" });
});

test("소방과 의약품 도매상 신규 면허는 기존 사업자의 등록 구분과 관련 여부 필수", () => {
  for (const [industry, key] of [["fire", "fireFighting"], ["pharmaceutical", "pharmaceutical"]]) {
    for (const category of ["NEW", "ADD"]) {
      assert.throws(() => make(industry, "new-license", { category, currentStatus: "" }));
      const details = make(industry, "new-license", { category, businessStatus: "individual" })[key];
      assert.equal(details.licenseCategory, category);
      assert.equal(details.operatingIndustryName, "기타업");
      assert.ok(!("otherPurpose" in details));
    }
    assert.throws(() => make(industry, "new-license", { category: "" }));
    assert.ok(!("licenseCategory" in make(industry, "new-license", startup)[key]));
  }
});

test("의약품 세부 업종 변경 시 면허 정보 제외", () => {
  for (const pharmaceuticalTarget of ["medical-gas", "radioactive-pharmaceutical"]) {
    const payload = make("pharmaceutical", "new-license", { pharmaceuticalTarget });
    assert.equal(payload.purpose, "NEW_PERMIT");
    assert.deepEqual(payload.pharmaceutical, { registrationStatus: "YES", sector: pharmaceuticalTarget === "medical-gas" ? "MEDICAL_GAS" : "RADIOPHARMACEUTICAL" });
  }
  for (const purpose of ["transfer", "capital-change"]) assert.equal(make("pharmaceutical", purpose, startup).pharmaceutical.otherPurpose, "참고");
});

test("산림 사업자와 등록 여부별 목적 및 복수 분야", () => {
  assert.throws(() => make("forestry", "change", { businessStatus: "individual" }));
  assert.throws(() => make("forestry", "new-registration"));
  assert.throws(() => make("forestry", "change", { forestryFields: [] }));
  assert.equal(make("forestry", "change", { registrationStatus: "no" }).purpose, "NEW_REGISTRATION");
  assert.equal(make("forestry", "new-registration", { registrationStatus: "unsure" }).purpose, "NEW_REGISTRATION");
  assert.deepEqual(make("forestry", "", startup).forestry, {
    sectors: ["FOREST_TRAIL_CREATION_AND_MANAGEMENT", "URBAN_FOREST_CREATION_AND_MANAGEMENT"], additionalRequest: "참고",
  });
});

test("국가유산 구분별 단일 업종과 선택 입력", () => {
  assert.equal(make("national-heritage", "general-national-heritage-repair").nationalHeritage.sector, "REPAIR_AND_DANCHEONG");
  assert.equal(make("national-heritage", "specialty-national-heritage-repair").nationalHeritage.sector, "CARPENTRY");
  assert.throws(() => make("national-heritage", "specialty-national-heritage-repair", { heritageSector: "" }));
  assert.deepEqual(make("national-heritage", "national-heritage-design", { ...startup, note: "" }).nationalHeritage, { repairType: "SURVEY_DESIGN" });
  assert.equal(make("national-heritage", "national-heritage-supervision").nationalHeritage.sector, undefined);
});

test("회원 첨부파일은 공통 요청을 변경하지 않으며 기타 양식은 유지", () => {
  const payload = make("fire", "transfer");
  assert.deepEqual(attachClientFiles(payload, [2]), { ...payload, attachmentFileIds: [2] });
  assert.ok(!("attachmentFileIds" in payload));
  assert.equal(make("other", "custom").diagnosisReasonDetail, "직접 입력 · 기타 · 참고");
  assert.throws(() => make("other", "custom", { note: "" }));
});
