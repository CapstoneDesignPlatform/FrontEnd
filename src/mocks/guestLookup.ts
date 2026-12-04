import type { AnnouncementDetail } from "../api/clientAnnouncementsModel";
import { GuestApiError } from "../api/guestApiError";
import { mapGuestAnnouncements } from "../api/guestLookupMappers";
import {
  CODE_LENGTH,
  confirmCode,
  phoneDigits,
  phoneError,
  secondsUntilResend,
  type IssuedCode,
} from "../app/utils/phoneVerification";
import type { GuestLookupApi } from "../types/guestLookup";

/** 이 번호로 조회하면 예시 의뢰 2건이 나온다. 다른 번호는 의뢰가 없는 것으로 처리한다. */
export const mockGuestPhone = "01012345678";
/** 다른 번호로 등록된 의뢰. 403(권한 없음) 응답을 확인할 때 쓴다. */
export const mockOtherGuestAnnouncementCode = "Z9Y8X7W6";

const TOKEN_TTL_SECONDS = 1800;

// 목록 응답은 서버와 같은 모양(snake_case, 코드값)으로 둔다.
const mockGuestAnnouncementRows = [
  {
    id: 12, user_id: null, client_info_id: 30,
    announcement_code: "7KQ2MZ9H",
    industry: "CONSTRUCTION", purpose: "REQUIRED_LICENSE",
    business_owner_type: "CORPORATION",
    category: "NEW", current_industry: "NON_CONSTRUCTION_RELATED", current_industry_detail: null,
    current_license: null, job_type: null, required_license: "토목공사업",
    capital: 5.0, capital_scale: 50,
    diagnosis_reason: null, diagnosis_reason_detail: null,
    status: "CLOSED", created_at: "2026-12-01T09:30:00",
  },
  {
    id: 15, user_id: null, client_info_id: 31,
    announcement_code: "M4T8XW3P",
    industry: "CONSTRUCTION", purpose: "ETC",
    business_owner_type: "CORPORATION",
    category: null, current_industry: null, current_industry_detail: null,
    current_license: null, job_type: null, required_license: null,
    capital: 3.0, capital_scale: null,
    diagnosis_reason: "CAPITAL_CHANGE", diagnosis_reason_detail: null,
    status: "ACTIVE", created_at: "2026-12-03T10:00:00",
  },
];

const clientInfo: AnnouncementDetail["client_info"] = {
  company_name: "(주)테스트건설",
  business_number: "123-45-67890",
  representative_name: "홍길동",
  address: "서울특별시 강남구 테헤란로 123",
  email: "test@example.com",
  contact: "010-1234-5678",
  founded_date: "2020-01-15",
  capital: 5,
};

const mockGuestAnnouncementDetails: Record<string, { ownerPhone: string; detail: AnnouncementDetail }> = {
  "7KQ2MZ9H": {
    ownerPhone: mockGuestPhone,
    detail: {
      announcement_code: "7KQ2MZ9H",
      registered_at: "2026-12-01",
      industry: "건설업",
      purpose: "면허 등록",
      business_owner_type: "법인 사업자",
      required_license: "토목공사업",
      current_industry: "비 건설업 관련",
      capital_scale: 50,
      status: "CLOSED",
      progress_step: 3,
      bids: [
        { bid_id: 1, expert_name: "김전문", business_name: "건설면허 컨설팅", bid_amount: 2500000, final_amount: null, status: "PENDING" },
        { bid_id: 2, expert_name: "이상담", business_name: "면허취득 도우미", bid_amount: 2300000, final_amount: null, status: "PENDING" },
        { bid_id: 3, expert_name: "박컨설팅", business_name: "건설업 전문가", bid_amount: 2800000, final_amount: null, status: "PENDING" },
      ],
      client_info: clientInfo,
    },
  },
  M4T8XW3P: {
    ownerPhone: mockGuestPhone,
    detail: {
      announcement_code: "M4T8XW3P",
      registered_at: "2026-12-03",
      industry: "건설업",
      purpose: "기타",
      business_owner_type: "법인 사업자",
      required_license: null,
      current_industry: null,
      capital_scale: null,
      status: "ACTIVE",
      progress_step: 2,
      bids: [],
      client_info: { ...clientInfo, capital: 3 },
    },
  },
  [mockOtherGuestAnnouncementCode]: {
    ownerPhone: "01099990000",
    detail: {
      announcement_code: mockOtherGuestAnnouncementCode,
      registered_at: "2026-11-28",
      industry: "건설업",
      purpose: "실태조사",
      business_owner_type: "개인 사업자",
      required_license: null,
      current_industry: null,
      capital_scale: null,
      status: "ACTIVE",
      progress_step: 2,
      bids: [],
      client_info: { ...clientInfo, company_name: "다른 의뢰인", contact: "010-9999-0000" },
    },
  },
};

let issued: IssuedCode | null = null;

// 실제 토큰은 서버가 서명한다. 예시 토큰은 새로고침 뒤에도 확인할 수 있게 번호와 만료 시각을 담아 둔다.
function issueToken(phone: string, now: number) {
  return `mock-phone-token.${phone}.${now + TOKEN_TTL_SECONDS * 1000}`;
}

function phoneOfToken(phoneToken: string): string {
  const [prefix, phone, expiresAt] = phoneToken.split(".");
  if (prefix !== "mock-phone-token" || phoneError(phone ?? "") || !(Number(expiresAt) > Date.now())) {
    throw new GuestApiError(401, "휴대폰 인증이 필요합니다.");
  }
  return phone;
}

/**
 * 서버가 할 일을 브라우저 안에서 흉내 낸다. 응답 상태와 문구는 서버 명세와 같게 맞췄고,
 * 확인번호는 카카오톡 대신 previewCode로 돌려준다.
 */
export const guestLookupMockApi: GuestLookupApi = {
  async sendCode(rawPhone) {
    const phone = phoneDigits(rawPhone);
    if (phoneError(phone)) throw new GuestApiError(400, "올바른 휴대폰 번호가 아닙니다.");

    const now = Date.now();
    if (secondsUntilResend(issued, phone, now) > 0) throw new GuestApiError(429, "잠시 후 다시 요청해주세요.");

    const random = window.crypto.getRandomValues(new Uint32Array(1))[0];
    const code = String(random % 10 ** CODE_LENGTH).padStart(CODE_LENGTH, "0");
    issued = { phone, code, issuedAt: now, attempts: 0 };
    return { previewCode: code };
  },

  async verifyCode(rawPhone, code) {
    if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) throw new GuestApiError(400, "인증번호는 6자리 숫자입니다.");

    const phone = phoneDigits(rawPhone);
    const now = Date.now();
    const result = confirmCode(issued, phone, code, now);
    issued = result.issued;
    // 서버는 틀림, 만료, 이미 사용, 5회 초과를 구분해 주지 않는다.
    if (!result.ok) throw new GuestApiError(400, "인증번호가 올바르지 않거나 만료되었습니다.");

    return { phoneToken: issueToken(phone, now), expiresIn: TOKEN_TTL_SECONDS };
  },

  async getAnnouncements(phoneToken) {
    const phone = phoneOfToken(phoneToken);
    const rows = phone === mockGuestPhone ? mockGuestAnnouncementRows : [];
    // 서버처럼 최신순으로 돌려준다.
    return mapGuestAnnouncements([...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)));
  },

  async getAnnouncement(phoneToken, code) {
    const phone = phoneOfToken(phoneToken);
    const found = mockGuestAnnouncementDetails[code];
    if (!found) throw new GuestApiError(404, "존재하지 않는 공고입니다.");
    if (found.ownerPhone !== phone) throw new GuestApiError(403, "공고에 대한 권한이 없습니다.");
    return structuredClone(found.detail);
  },
};
