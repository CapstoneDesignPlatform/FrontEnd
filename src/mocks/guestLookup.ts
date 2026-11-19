import {
  CODE_LENGTH,
  CODE_TTL_SECONDS,
  RESEND_COOLDOWN_SECONDS,
  confirmCode,
  isSessionValid,
  parseGuestSession,
  secondsUntilResend,
  type GuestSession,
  type IssuedCode,
} from "../app/utils/phoneVerification";
import type { GuestLookupApi, GuestRequestDetail, GuestRequestSummary } from "../types/guestLookup";

/** 이 번호로 조회하면 예시 의뢰 2건이 나온다. 다른 번호는 의뢰가 없는 것으로 처리한다. */
export const mockGuestPhone = "01012345678";

const companyInfo: GuestRequestDetail["companyInfo"] = {
  companyName: "(주)테스트건설",
  businessNumber: "123-45-67890",
  representative: "홍길동",
  address: "서울특별시 강남구 테헤란로 123",
  phoneNumber: "02-1234-5678",
  email: "test@example.com",
  establishDate: "2020-01-15",
  capital: "100,000,000원",
};

export const mockGuestRequests: GuestRequestDetail[] = [
  {
    id: 1,
    projectCode: "REQ-20260406-ABCD",
    title: "일반건설업(토목공사업) 신규 면허 취득",
    registrationDate: "2026-04-01",
    industry: "건설업",
    businessType: "법인 사업자",
    category: "필요 면허",
    requiredLicense: "일반건설업(토목공사업)",
    currentIndustry: "비건설업",
    assetScale: "50억원",
    currentStep: 3,
    bids: [
      { id: 1, expertName: "김전문", companyName: "건설면허 컨설팅", phone: "010-1234-5678", email: "kim@pro.com", expertIntro: "건설 면허 10년 경력자입니다.", proposedAmount: 2500000, confirmedAmount: 0, isSelected: false },
      { id: 2, expertName: "이상담", companyName: "면허취득 도우미", phone: "010-2345-6789", email: "lee@help.com", expertIntro: "신속한 처리를 약속드립니다.", proposedAmount: 2300000, confirmedAmount: 0, isSelected: false },
      { id: 3, expertName: "박컨설팅", companyName: "건설업 전문가", phone: "010-3456-7890", email: "park@biz.com", expertIntro: "최상의 컨설팅을 제공합니다.", proposedAmount: 2800000, confirmedAmount: 0, isSelected: false },
    ],
    companyInfo,
  },
  {
    id: 2,
    projectCode: "REQ-20260412-EFGH",
    title: "전기공사업 실태조사",
    registrationDate: "2026-04-12",
    industry: "전기공사업",
    businessType: "법인 사업자",
    category: "실태조사",
    requiredLicense: "전기공사업",
    currentIndustry: "전기공사업",
    assetScale: "12억원",
    currentStep: 1,
    bids: [
      { id: 4, expertName: "최진단", companyName: "한빛경영진단", phone: "010-4567-8901", email: "choi@hanbit.com", expertIntro: "전기공사업 실태조사를 전문으로 합니다.", proposedAmount: 1800000, confirmedAmount: 0, isSelected: false },
    ],
    companyInfo,
  },
];

const sessionKey = "jindanmatch.mock.guestSession.v1";
let issued: IssuedCode | null = null;

function readSession(): GuestSession | null {
  try {
    const session = parseGuestSession(JSON.parse(window.sessionStorage.getItem(sessionKey) ?? "null"));
    return isSessionValid(session, Date.now()) ? session : null;
  } catch {
    return null;
  }
}

function requestsOf(phone: string) {
  return phone === mockGuestPhone ? mockGuestRequests : [];
}

function summarize(request: GuestRequestDetail): GuestRequestSummary {
  return {
    projectCode: request.projectCode,
    title: request.title,
    registrationDate: request.registrationDate,
    currentStep: request.currentStep,
    bidCount: request.bids.length,
  };
}

/** 서버가 할 일을 브라우저 안에서 흉내 낸다. 확인번호는 카카오톡 대신 응답의 previewCode로 돌려준다. */
export const guestLookupMockApi: GuestLookupApi = {
  async requestCode(phone) {
    const now = Date.now();
    const retryAfterSeconds = secondsUntilResend(issued, phone, now);
    if (retryAfterSeconds > 0) return { ok: false, reason: "cooldown", retryAfterSeconds };

    const random = window.crypto.getRandomValues(new Uint32Array(1))[0];
    const code = String(random % 10 ** CODE_LENGTH).padStart(CODE_LENGTH, "0");
    issued = { phone, code, issuedAt: now, attempts: 0 };
    return {
      ok: true,
      expiresInSeconds: CODE_TTL_SECONDS,
      resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
      previewCode: code,
    };
  },

  async confirmCode(phone, code) {
    const now = Date.now();
    const result = confirmCode(issued, phone, code, now);
    issued = result.issued;
    if (!result.ok) return { ok: false, reason: result.reason, remainingAttempts: result.remainingAttempts };

    const session: GuestSession = { phone, verifiedAt: now };
    window.sessionStorage.setItem(sessionKey, JSON.stringify(session));
    return { ok: true, requests: requestsOf(phone).map(summarize) };
  },

  async getSession() {
    const session = readSession();
    return session && { phone: session.phone, requests: requestsOf(session.phone).map(summarize) };
  },

  async getRequest(projectCode) {
    const session = readSession();
    if (!session) return null;
    const request = requestsOf(session.phone).find((item) => item.projectCode === projectCode);
    return request ? structuredClone(request) : null;
  },

  async endSession() {
    window.sessionStorage.removeItem(sessionKey);
  },
};
