import type { AdminExpertNtsVerification } from "./expertApi";

export function presentAdminNtsVerification(value: AdminExpertNtsVerification) {
  return {
    operation: value.kind === "STATUS" ? "사업자등록 상태 조회" : "사업자등록정보 일치 확인",
    execution: value.executionStatus === "RUNNING" ? "조회 진행 중"
      : value.executionStatus === "SUCCEEDED" ? "조회 완료" : "조회 실패",
    authenticity: value.authenticity === "MATCH" ? "입력 정보 확인됨"
      : value.authenticity === "NOT_CONFIRMED" ? "입력 정보가 확인되지 않음"
        : value.authenticity === "NOT_REQUESTED" ? "정보 일치 확인 미수행" : "정보 확인 불가",
    businessState: value.businessState === "ACTIVE" ? "계속사업자"
      : value.businessState === "SUSPENDED" ? "휴업"
        : value.businessState === "CLOSED" ? "폐업"
          : value.businessState === "NOT_FOUND_OR_DELETED" ? "등록 정보 없음 또는 말소" : "상태 미확인",
    validity: value.validity === "CURRENT" ? "현재 제출 정보와 일치" : "이전 정보 기준 · 재검토 필요",
    failure: value.failure === "NONE" ? null : value.failure,
  };
}
