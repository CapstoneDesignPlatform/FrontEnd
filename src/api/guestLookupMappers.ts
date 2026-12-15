/** 비회원 의뢰 목록의 한 줄. 서버 응답(GET /announcements/guest)을 화면용으로 바꾼 것이다. */
export interface GuestAnnouncementSummary {
  code: string;
  title: string;
  businessOwnerType: string;
  status: string;
  statusLabel: string;
  /** 등록일(YYYY-MM-DD). 서버 값을 읽을 수 없으면 빈 문자열. */
  registeredAt: string;
}

// 목록 응답은 코드값(CONSTRUCTION 등)으로 내려온다. 화면에는 한글 이름으로 보여준다.
const industryLabels: Record<string, string> = {
  CONSTRUCTION: "건설업",
  ELECTRICAL: "전기공사업",
  ETC: "기타",
  FIRE_FIGHTING: "소방시설공사업",
  INFORMATION_COMMUNICATION: "정보통신공사업",
  PHARMACEUTICAL: "의약품",
  FORESTRY: "산림",
  NATIONAL_HERITAGE: "국가유산",
};

const purposeLabels: Record<string, string> = {
  NEW_REGISTRATION: "신규 등록",
  ADDITIONAL_REGISTRATION: "추가 등록",
  CHANGE_DIAGNOSIS: "변경 관련 진단",
  SURVEY_RESPONSE: "실태조사 대응",
  NEW_PERMIT: "신규 허가 취득",
  BUSINESS_TRANSFER: "양도·양수",
  CAPITAL_CHANGE: "자본금 변경",
  CAPITAL_CONFIRMATION: "자본금 확인",
  ACQUISITION_TRANSFER: "양수·양도",
  MERGER: "합병",
  REGISTRATION_STANDARD_REPORT: "등록기준 신고",
  REQUIRED_LICENSE: "면허 등록",
  STATUS_INVESTIGATION: "실태조사",
  ETC: "기타",
};

const businessOwnerTypeLabels: Record<string, string> = {
  CORPORATION: "법인 사업자",
  INDIVIDUAL: "개인 사업자",
  STARTUP: "창업 예정",
};

const statusLabels: Record<string, string> = {
  ACTIVE: "입찰 중",
  CLOSED: "마감",
  CANCELLED: "취소",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/** 모르는 코드값은 지어내지 않고 서버가 준 값을 그대로 보여준다. */
function label(labels: Record<string, string>, value: unknown) {
  const code = text(value);
  return labels[code] ?? code;
}

/** 서버의 비회원 의뢰 목록 응답을 화면용 목록으로 바꾼다. 형식이 맞지 않으면 오류를 던진다. */
export function mapGuestAnnouncements(value: unknown): GuestAnnouncementSummary[] {
  if (!Array.isArray(value) || !value.every((item) => isRecord(item) && text(item.announcement_code))) {
    throw new Error("의뢰 목록 응답 형식을 확인할 수 없습니다. 다시 조회해 주세요.");
  }

  return (value as Record<string, unknown>[]).map((item) => {
    const status = text(item.status);
    return {
      code: text(item.announcement_code),
      title: item.industry === "INFORMATION_COMMUNICATION" && !item.purpose ? "정보통신공사업 진단" : [label(industryLabels, item.industry), label(purposeLabels, item.purpose), text(item.required_license)]
        .filter(Boolean)
        .join(" · ") || "의뢰",
      businessOwnerType: label(businessOwnerTypeLabels, item.business_owner_type),
      status,
      statusLabel: statusLabels[status] ?? "상태 확인 필요",
      registeredAt: /^\d{4}-\d{2}-\d{2}/.test(text(item.created_at)) ? text(item.created_at).slice(0, 10) : "",
    };
  });
}
