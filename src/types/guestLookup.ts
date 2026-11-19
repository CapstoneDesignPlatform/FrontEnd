import type { ConfirmFailure } from "../app/utils/phoneVerification";

/** 의뢰 진행 단계 이름. currentStep은 1부터 시작한다. */
export const guestRequestSteps = [
  "필요 정보 등록",
  "마감",
  "결재",
  "진단시작",
  "협회 경유",
  "작성 완료 및 발송",
  "수령",
] as const;

export interface GuestBid {
  id: number;
  expertName: string;
  companyName: string;
  phone: string;
  email: string;
  expertIntro: string;
  proposedAmount: number;
  confirmedAmount: number;
  isSelected: boolean;
}

export interface GuestRequestDetail {
  id: number;
  projectCode: string;
  title: string;
  registrationDate: string;
  industry: string;
  businessType: string;
  category: string;
  requiredLicense: string;
  currentIndustry: string;
  assetScale: string;
  /** 진행 단계. 1(필요 정보 등록)부터 7(수령)까지. */
  currentStep: number;
  bids: GuestBid[];
  companyInfo: {
    companyName: string;
    businessNumber: string;
    representative: string;
    address: string;
    phoneNumber: string;
    email: string;
    establishDate: string;
    capital: string;
  };
}

export type GuestRequestSummary = Pick<
  GuestRequestDetail,
  "projectCode" | "title" | "registrationDate" | "currentStep"
> & { bidCount: number };

export type RequestCodeResult =
  | {
      ok: true;
      expiresInSeconds: number;
      resendAfterSeconds: number;
      /** 예시 모드에서만 내려온다. 실제 서비스에서는 카카오톡으로만 전달한다. */
      previewCode?: string;
    }
  | { ok: false; reason: "cooldown"; retryAfterSeconds: number };

export type ConfirmCodeResult =
  | { ok: true; requests: GuestRequestSummary[] }
  | { ok: false; reason: ConfirmFailure; remainingAttempts: number };

export interface GuestLookupApi {
  /** 휴대폰 번호(숫자 11자리)로 확인번호를 보낸다. */
  requestCode(phone: string): Promise<RequestCodeResult>;
  /** 확인번호가 맞으면 조회 세션을 만들고 그 번호로 등록한 의뢰 목록을 돌려준다. */
  confirmCode(phone: string, code: string): Promise<ConfirmCodeResult>;
  /** 조회 세션이 유효하면 확인된 휴대폰 번호와 의뢰 목록을, 아니면 null을 돌려준다. */
  getSession(): Promise<{ phone: string; requests: GuestRequestSummary[] } | null>;
  /** 조회 세션의 휴대폰 번호로 등록한 의뢰만 돌려준다. 세션이 없거나 남의 의뢰면 null. */
  getRequest(projectCode: string): Promise<GuestRequestDetail | null>;
  endSession(): Promise<void>;
}
