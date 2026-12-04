import type { AnnouncementDetail } from "../api/clientAnnouncementsModel";
import type { GuestAnnouncementSummary } from "../api/guestLookupMappers";

/** 인증번호 용도. 카카오톡 문구만 다르다. CREATE: 의뢰 등록용, LOOKUP: 의뢰 조회용. */
export type PhonePurpose = "CREATE" | "LOOKUP";

/**
 * 비회원 휴대폰 인증과 의뢰 조회. 서버 명세(알림톡·휴대폰 인증 API)와 같은 순서로 부른다.
 * 실패하면 GuestApiError(HTTP 상태 + 서버 message)를 던진다.
 */
export interface GuestLookupApi {
  /** POST /auth/phone/send. 예시 모드에서만 화면에 보여줄 확인번호(previewCode)를 돌려준다. */
  sendCode(phone: string, purpose: PhonePurpose): Promise<{ previewCode?: string }>;
  /** POST /auth/phone/verify. phoneToken은 expiresIn초 동안 유효하다. */
  verifyCode(phone: string, code: string): Promise<{ phoneToken: string; expiresIn: number }>;
  /** GET /announcements/guest. 인증한 번호로 등록한 의뢰를 최신순으로 돌려준다. */
  getAnnouncements(phoneToken: string): Promise<GuestAnnouncementSummary[]>;
  /** GET /announcements/{code}. 다른 번호의 의뢰면 403, 없는 코드면 404. */
  getAnnouncement(phoneToken: string, code: string): Promise<AnnouncementDetail>;
}
