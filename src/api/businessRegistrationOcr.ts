import { apiClient } from "./apiClient";

export interface BusinessRegistrationOcrCandidate<T = string> {
  value: T | null;
  raw: string | null;
  valid: boolean;
  reason: string | null;
  label: string | null;
  evidence: string | null;
  line_number: number;
  page_number: number | null;
}

export interface BusinessRegistrationOcrField<T = string> {
  status: "CANDIDATE" | "MISSING" | "INVALID" | "NEEDS_CONFIRMATION";
  value: T | null;
  candidates: BusinessRegistrationOcrCandidate<T>[];
}

export interface BusinessRegistrationOcrExtraction {
  file_id: number;
  ocr_revision: number;
  ocr_status: "NOT_STARTED" | "RUNNING" | "SUCCEEDED" | "EMPTY" | "FAILED";
  extraction_status: "OCR_NOT_SUCCEEDED" | "OCR_TEXT_UNAVAILABLE" | "AVAILABLE";
  reference_only: boolean;
  requires_user_confirmation: boolean;
  extracted: {
    business_number: BusinessRegistrationOcrField<string>;
    representative_name: BusinessRegistrationOcrField<string>;
    company_name: BusinessRegistrationOcrField<string>;
    opening_date: BusinessRegistrationOcrField<string>;
  };
}

export function getBusinessRegistrationOcrExtraction(fileId: number) {
  return apiClient.get<BusinessRegistrationOcrExtraction>(`/files/${fileId}/ocr-extraction`);
}

export function runBusinessRegistrationOcr(fileId: number) {
  return apiClient.post<void>(`/files/${fileId}/ocr`, {});
}
