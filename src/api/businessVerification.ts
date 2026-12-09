import { apiClient } from "./apiClient";
import type { BusinessRegistrationInfoDto, BusinessVerificationKind } from "./businessVerificationPresentation";
import { buildBusinessVerificationRequest } from "./businessVerificationPresentation";

export {
  buildBusinessVerificationRequest,
  businessVerificationHttpError,
  describeBusinessVerification,
} from "./businessVerificationPresentation";
export type {
  BusinessRegistrationInfoDto,
  BusinessVerificationKind,
  BusinessVerificationResult,
} from "./businessVerificationPresentation";

function assertInfoDto(value: BusinessRegistrationInfoDto): BusinessRegistrationInfoDto {
  if (!Number.isSafeInteger(value?.id) || value.id <= 0
    || !Number.isSafeInteger(value.file_id) || value.file_id <= 0
    || !Number.isSafeInteger(value.input_revision) || value.input_revision < 0
    || !Number.isSafeInteger(value.ocr_revision) || value.ocr_revision < 0) {
    throw new Error("저장된 사업자정보 revision을 확인할 수 없습니다.");
  }
  return value;
}

export async function uploadBusinessRegistrationPdf(file: File) {
  const body = new FormData();
  body.append("file", file);
  const response = await apiClient.post<{ file: { id: number } }>("/files", {
    body,
    query: { purpose: "BUSINESS_REGISTRATION" },
  });
  if (!Number.isSafeInteger(response?.file?.id) || response.file.id <= 0) {
    throw new Error("서버가 유효한 사업자등록증 파일 ID를 반환하지 않았습니다.");
  }
  return response.file.id;
}

export async function persistConfirmedBusinessInfo(input: {
  id?: number;
  fileId: number;
  businessNumber: string;
  representativeName: string;
  companyName: string;
  openingDate: string;
}) {
  const body = {
    file_id: input.fileId,
    business_number: input.businessNumber,
    representative_name: input.representativeName,
    company_name: input.companyName,
    opening_date: input.openingDate,
  };
  const saved = input.id
    ? await apiClient.patch<BusinessRegistrationInfoDto>(`/expert/me/business-registration-info/${input.id}`, { body })
    : await apiClient.post<BusinessRegistrationInfoDto>("/expert/me/business-registration-info", { body });
  const validSaved = assertInfoDto(saved);
  if (validSaved.file_id !== input.fileId) throw new Error("저장된 사업자정보와 제출 파일이 일치하지 않습니다.");

  const confirmed = await apiClient.request<BusinessRegistrationInfoDto>(
    `/expert/me/business-registration-info/${validSaved.id}/confirmation`,
    {
      method: "PUT",
      body: {
        file_id: validSaved.file_id,
        ocr_revision: validSaved.ocr_revision,
        business_number: input.businessNumber,
        representative_name: input.representativeName,
        company_name: input.companyName,
        opening_date: input.openingDate,
      },
    },
  );
  const validConfirmed = assertInfoDto(confirmed);
  if (validConfirmed.id !== validSaved.id || validConfirmed.file_id !== input.fileId
    || validConfirmed.confirmation_current !== true) {
    throw new Error("사용자 확인과 최신 OCR revision을 서버에서 확인하지 못했습니다.");
  }
  return validConfirmed;
}

export async function executeBusinessVerification(id: number, info: BusinessRegistrationInfoDto, kind: BusinessVerificationKind) {
  return apiClient.post<import("./businessVerificationPresentation").BusinessVerificationResult>(
    `/expert/me/business-registration-info/${id}/verifications`,
    { body: buildBusinessVerificationRequest(info, kind) },
  );
}

export function getLatestBusinessVerification(id: number) {
  return apiClient.get<import("./businessVerificationPresentation").BusinessVerificationResult>(`/expert/me/business-registration-info/${id}/verifications/latest`);
}
