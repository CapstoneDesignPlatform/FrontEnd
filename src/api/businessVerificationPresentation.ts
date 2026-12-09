export type BusinessVerificationKind = "VALIDATE" | "STATUS";

export interface BusinessRegistrationInfoDto {
  id: number;
  file_id: number;
  business_number: string;
  representative_name: string;
  company_name: string;
  opening_date: string | null;
  input_revision: number;
  ocr_revision: number;
  confirmation_current: boolean;
}

export interface BusinessVerificationResult {
  execution_id: string;
  execution_status: "RUNNING" | "SUCCEEDED" | "FAILED";
  kind: BusinessVerificationKind;
  authenticity: "MATCH" | "NOT_CONFIRMED" | "NOT_REQUESTED" | "UNAVAILABLE";
  business_state: "ACTIVE" | "SUSPENDED" | "CLOSED" | "NOT_FOUND_OR_DELETED" | "UNKNOWN";
  failure: "NONE" | "DISABLED" | "CONFIGURATION" | "TIMEOUT" | "NETWORK" | "INTERRUPTED" | "AUTHENTICATION" | "RATE_LIMIT" | "REQUEST_REJECTED" | "PROVIDER_ERROR" | "INVALID_RESPONSE" | "EXECUTION_EXPIRED" | "RESULT_STORAGE_FAILED" | "INTERNAL_ERROR";
  validity: "CURRENT" | "STALE";
  file_id: number;
  ocr_revision: number;
  input_revision: number;
  status_lookup_performed: boolean;
  requested_at: string;
  completed_at: string | null;
}

export function buildBusinessVerificationRequest(info: BusinessRegistrationInfoDto, kind: BusinessVerificationKind) {
  return { kind, file_id: info.file_id, ocr_revision: info.ocr_revision, input_revision: info.input_revision } as const;
}

export function businessVerificationHttpError(error: unknown) {
  const status = typeof error === "object" && error !== null && "status" in error
    ? Number((error as { status?: unknown }).status) : 0;
  if (!status) return error instanceof Error ? error.message : "사업자정보 검증을 완료하지 못했습니다.";
  switch (status) {
    case 400: return "입력한 사업자정보를 확인해 주세요. 필수 입력과 날짜 형식이 필요합니다.";
    case 401: return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
    case 403: return "본인 전문가 사업자정보만 검증할 수 있습니다.";
    case 404: return "사업자정보 또는 최근 검증 결과를 찾을 수 없습니다.";
    case 409: return "파일, OCR 또는 입력 revision이 변경됐습니다. 최신 OCR과 정보를 다시 확인해 주세요.";
    case 503: return "국세청 검증 서비스를 현재 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.";
    default: return "국세청 검증 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  }
}

export function describeBusinessVerification(result: BusinessVerificationResult) {
  if (result.validity === "STALE") return "입력 정보 또는 문서 revision이 바뀌어 이전 결과가 최신 상태가 아닙니다. 다시 검증해 주세요.";
  if (result.execution_status === "RUNNING") return "국세청 확인을 처리하고 있습니다.";
  if (result.failure !== "NONE" || result.authenticity === "UNAVAILABLE") {
    const failures: Record<BusinessVerificationResult["failure"], string> = {
      NONE: "검증 결과를 확인할 수 없습니다.",
      DISABLED: "서버에서 국세청 검증 기능이 비활성화되어 있습니다.",
      CONFIGURATION: "서버의 국세청 연동 설정을 확인할 수 없습니다.",
      TIMEOUT: "국세청 응답 시간이 초과됐습니다.",
      NETWORK: "국세청에 연결할 수 없습니다.",
      INTERRUPTED: "국세청 요청이 중단됐습니다.",
      AUTHENTICATION: "서버의 국세청 인증이 거부됐습니다.",
      RATE_LIMIT: "국세청 요청 한도에 도달했습니다. 자동 재시도는 수행하지 않았습니다.",
      REQUEST_REJECTED: "국세청이 요청을 거부했습니다. 입력 정보와 요청 조건을 확인해 주세요.",
      PROVIDER_ERROR: "국세청 제공자에서 오류를 반환했습니다.",
      INVALID_RESPONSE: "국세청 응답을 안전하게 해석하지 못했습니다.",
      EXECUTION_EXPIRED: "검증 처리 시간이 만료됐습니다. 최신 결과를 확인해 주세요.",
      RESULT_STORAGE_FAILED: "검증은 완료됐을 수 있지만 결과 저장에 실패했습니다. 최신 결과를 조회해 주세요.",
      INTERNAL_ERROR: "서버 내부에서 검증을 완료하지 못했습니다.",
    };
    return failures[result.failure];
  }
  if (result.kind === "STATUS") {
    const state: Record<BusinessVerificationResult["business_state"], string> = {
      ACTIVE: "사업자 상태가 계속사업자로 조회됐습니다.",
      SUSPENDED: "사업자 상태가 휴업자로 조회됐습니다.",
      CLOSED: "사업자 상태가 폐업자로 조회됐습니다.",
      NOT_FOUND_OR_DELETED: "등록되지 않았거나 말소된 사업자로 조회됐습니다.",
      UNKNOWN: "사업자 상태를 확인할 수 없습니다.",
    };
    return state[result.business_state];
  }
  if (result.authenticity === "MATCH") return "입력한 사업자정보가 국세청 진위확인 응답과 일치했습니다. 문서 원본의 위·변조를 판정한 결과는 아닙니다.";
  if (result.authenticity === "NOT_CONFIRMED") return "입력한 사업자정보가 국세청 진위확인에서 확인되지 않았습니다. 위·변조 확정 판정은 아닙니다.";
  return "국세청 진위확인 결과를 확인할 수 없습니다.";
}
