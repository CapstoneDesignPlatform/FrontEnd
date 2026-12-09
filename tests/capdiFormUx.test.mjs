import test from "node:test";
import assert from "node:assert/strict";
import { getExpertVerificationFileError } from "../src/app/components/expert/verification/verificationFileValidation.ts";
import { validateBusinessOpeningDate, validateBusinessRegistrationNumber, validateCertificateExpiryDate, validateCertificateIssueDate } from "../src/app/components/expert/verification/verificationFieldValidation.ts";
import { getClientAttachmentError } from "../src/app/components/client/clientAttachmentValidation.ts";
import { validateGuestClientInfo } from "../src/app/pages/client/guestClientValidation.ts";
import { formatBusinessNumber } from "../src/app/utils/businessNumber.ts";
import { buildGuestClientInfoRequest } from "../src/api/guestClientPayload.ts";
import { attachClientFiles } from "../src/app/pages/client/createProject/announcementPayload.ts";

test("expert verification accepts only PDF extension and PDF MIME up to 10 MiB", () => {
  assert.equal(getExpertVerificationFileError({ name: "license.pdf", type: "application/pdf", size: 10 * 1024 * 1024 }), "");
  assert.match(getExpertVerificationFileError({ name: "license.jpg", type: "image/jpeg", size: 20 }), /PDF/);
  assert.match(getExpertVerificationFileError({ name: "license.pdf", type: "image/png", size: 20 }), /PDF/);
  assert.match(getExpertVerificationFileError({ name: "license.pdf", type: "application/pdf", size: 0 }), /10 MiB/);
  assert.match(getExpertVerificationFileError({ name: "license.pdf", type: "application/pdf", size: 10 * 1024 * 1024 + 1 }), /10 MiB/);
});

test("expert business number and certificate dates are validated", () => {
  assert.equal(validateBusinessRegistrationNumber("123-45-67890"), "");
  assert.notEqual(validateBusinessRegistrationNumber("123-45-6789"), "");
  assert.notEqual(validateCertificateIssueDate("2031-01-01", "2030-01-01"), "");
  assert.notEqual(validateCertificateIssueDate("2029-02-30", "2030-01-01"), "");
  assert.equal(validateCertificateIssueDate("2029-01-01", "2030-01-01"), "");
  assert.notEqual(validateCertificateExpiryDate("2029-01-01", "2028-12-31"), "");
  assert.notEqual(validateCertificateExpiryDate("2029-01-01", "2029-02-30"), "");
  assert.equal(validateBusinessOpeningDate("2020-01-01", "2026-12-10"), "");
  assert.notEqual(validateBusinessOpeningDate("2030-01-01", "2026-12-10"), "");
});

test("client attachments follow backend extension/MIME and size constraints", () => {
  assert.equal(getClientAttachmentError({ name: "brief.pdf", type: "application/pdf", size: 1024 }), "");
  assert.equal(getClientAttachmentError({ name: "photo.jpg", type: "image/jpeg", size: 1024 }), "");
  assert.equal(getClientAttachmentError({ name: "photo.png", type: "image/png", size: 1024 }), "");
  assert.match(getClientAttachmentError({ name: "script.exe", type: "application/pdf", size: 1024 }), /파일만/);
  assert.match(getClientAttachmentError({ name: "brief.pdf", type: "image/jpeg", size: 1024 }), /일치/);
  assert.match(getClientAttachmentError({ name: "brief.pdf", type: "application/pdf", size: 10 * 1024 * 1024 + 1 }), /10 MiB/);
});

test("guest company fields validate DTO-required values and optional formats", () => {
  const base = { representativeName: "합성 대표", contact: "010-0000-0000", email: "test@example.com", companyName: "", businessNumber: "123-45-67890", address: "서울 강남구", addressDetail: "테스트로 1", website: "example.test", description: "" };
  assert.deepEqual(validateGuestClientInfo(base), {});
  assert.ok(validateGuestClientInfo({ ...base, representativeName: "" }).representativeName);
  assert.ok(validateGuestClientInfo({ ...base, email: "bad" }).email);
  assert.ok(validateGuestClientInfo({ ...base, businessNumber: "123-45-6789" }).businessNumber);
  assert.ok(validateGuestClientInfo({ ...base, website: "javascript:alert(1)" }).website);
  assert.equal(formatBusinessNumber("1234567890"), "123-45-67890");
  assert.equal(formatBusinessNumber("12345678901"), "123-45-678901");
});

test("guest API payload merges selected address and detail without sending frontend-only field", () => {
  const payload = buildGuestClientInfoRequest({ representativeName: "합성 대표", contact: "01000000000", email: "test@example.com", companyName: "", businessNumber: "", address: "서울 강남구", addressDetail: "테스트로 1", website: "", description: "" }, "010-0000-0000");
  assert.equal(payload.address, "서울 강남구 테스트로 1");
  assert.equal(payload.contact, "010-0000-0000");
  assert.equal("addressDetail" in payload, false);
});

test("client announcement payload sends the exact uploaded file IDs", () => {
  const payload = { industry: "CONSTRUCTION", purpose: "ETC", businessOwnerType: "CORPORATION", capital: 0, capitalScale: 0, category: null, requiredLicense: null, currentIndustryStatus: null, currentIndustryDetail: null, heldLicense: null, diagnosisReason: null, diagnosisReasonDetail: null };
  assert.deepEqual(attachClientFiles(payload, [12, 34]).attachmentFileIds, [12, 34]);
  assert.deepEqual(attachClientFiles(payload, []).attachmentFileIds, []);
});
