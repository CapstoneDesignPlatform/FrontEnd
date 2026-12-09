import { userInstance } from "../instance";
import { adminExpertData, buildReviewDecision, requireReviewVersion } from "./adminReview";

export interface AdminExpertSummary {
  userId: number;
  expertProfileId: number;
  email: string;
  expertField: string | null;
  verificationStatus: "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string | null;
  name?: string | null;
  phone?: string | null;
  businessName?: string | null;
  representativeName?: string | null;
  businessNumber?: string | null;
  membershipGrade?: "BUSINESS" | "SPECIAL" | "PREMIUM" | string | null;
  appliedAt?: string | null;
  applicationDeadlineAt?: string | null;
  certificates?: Array<{ name: string; fileId: number }>;
  averageRating?: number | null;
}

export interface AdminExpertPage {
  content: AdminExpertSummary[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface AdminExpertStatistics {
  totalExperts: number;
  notSubmittedCount: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
}

export const ADMIN_EXPERT_STATISTICS_REFRESH_EVENT = "capdi:admin-expert-statistics-refresh";

export async function getExpertStatistics(): Promise<AdminExpertStatistics> {
  const response = await userInstance.get<{ success: boolean; data: AdminExpertStatistics }>("/admin/experts/statistics");
  const data = response.data?.data;
  const counts = data && [data.totalExperts, data.notSubmittedCount, data.pendingCount, data.approvedCount, data.rejectedCount];
  if (response.data?.success !== true || !Array.isArray(counts)
      || counts.some(value => !Number.isSafeInteger(value) || value < 0)
      || data.totalExperts !== data.notSubmittedCount + data.pendingCount + data.approvedCount + data.rejectedCount) {
    throw new Error("전문가 전체 통계 응답을 확인할 수 없습니다.");
  }
  return data;
}

export interface AdminExpertDetail {
  userId: number;
  expertProfileId: number;
  email: string;
  expertField: string | null;
  verificationStatus: "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string | null;
  updatedAt: string | null;
  reviewVersion?: number;
  reviewDocumentsCurrent?: boolean;
  appliedAt?: string | null;
  reviewedAt?: string | null;
  rejectedReason?: string | null;
  name?: string | null;
  phone?: string | null;
  verifiedAt?: string | null;
}

export interface AdminExpertCertificate {
  certificateId: number;
  fileId: number;
  ownerName: string;
  certificateTypeCode: string;
  certificateName?: string | null;
  certificateNumber: string;
  issueDate: string;
  expiryDate?: string | null;
  createdAt: string;
}

export interface AdminExpertBusinessInfo {
  businessRegistrationInfoId: number;
  fileId: number;
  businessNumber: string;
  representativeName: string;
  companyName: string;
  createdAt: string;
  updatedAt: string;
  latestNtsVerification: AdminExpertNtsVerification | null;
}

export interface AdminExpertNtsVerification {
  executionStatus: "RUNNING" | "SUCCEEDED" | "FAILED";
  kind: "VALIDATE" | "STATUS";
  authenticity: "MATCH" | "NOT_CONFIRMED" | "NOT_REQUESTED" | "UNAVAILABLE";
  businessState: "ACTIVE" | "SUSPENDED" | "CLOSED" | "NOT_FOUND_OR_DELETED" | "UNKNOWN";
  failure: string;
  validity: "CURRENT" | "STALE";
  fileId: number;
  ocrRevision: number;
  inputRevision: number;
  statusLookupPerformed: boolean;
  requestedAt: string;
  completedAt: string | null;
}

export interface AdminDocumentVerification {
  userId: number;
  fileId: number;
  documentType: "BUSINESS_REGISTRATION" | "CERTIFICATE";
  reviewVersion: number;
  ocrRevision: number;
  ocrStatus: "NOT_RUN" | "RUNNING" | "SUCCEEDED" | "EMPTY" | "FAILED";
  analyzedAt: string;
  overallStatus: "REVIEW_REQUIRED" | "NO_DISCREPANCY_FOUND" | "INSUFFICIENT_EVIDENCE";
  requiresHumanReview: true;
  fields: Array<{
    field: string;
    label: string;
    extractionStatus: "VALUE_FOUND" | "NOT_FOUND" | "AMBIGUOUS" | "UNAVAILABLE";
    extractedValue: string | null;
    submittedValue: string | null;
    comparisonStatus: "MATCH" | "MISMATCH" | "MISSING" | "UNVERIFIABLE";
    candidates: Array<{ value: string | null; valid: boolean; reason: string | null; lineNumber: number; evidence: string }>;
  }>;
}

export interface AdminAiDocumentAnalysis {
  userId: number;
  fileId: number;
  documentType: "BUSINESS_REGISTRATION" | "CERTIFICATE";
  reviewVersion: number;
  ocrRevision: number;
  analyzedAt: string;
  status: "NOT_CONFIGURED" | "NOT_NEEDED" | "INPUT_TOO_LARGE" | "COMPLETED" | "FAILED";
  provider: string;
  fields: Array<{
    field: string;
    value: string | null;
    evidence: string | null;
    evidenceStatus: "VERIFIED" | "REJECTED" | "UNVERIFIABLE";
    comparisonStatus: "MATCH" | "MISMATCH" | "UNVERIFIABLE";
  }>;
}

export function isAiDocumentAnalysisCurrent(
  analysis: AdminAiDocumentAnalysis,
  detail: AdminExpertDetail,
  fileId: number,
  ocrRevision: number,
): boolean {
  return analysis.userId === detail.userId
    && analysis.fileId === fileId
    && analysis.reviewVersion === detail.reviewVersion
    && analysis.ocrRevision === ocrRevision;
}

export const getExpertList = async (page = 0, size = 20, filters: { status?: AdminExpertSummary["verificationStatus"] | "ALL"; keyword?: string } = {}) => {
  const params: Record<string, number | string> = { page, size };
  if (filters.status && filters.status !== "ALL") params.status = filters.status;
  if (filters.keyword?.trim()) params.keyword = filters.keyword.trim();
  const response = await userInstance.get<{ success: boolean; data: AdminExpertPage | AdminExpertSummary[] }>("/admin/experts", { params });
  const raw = response.data?.data;
  if (response.data?.success !== true) throw new Error("전문가 목록 응답을 확인할 수 없습니다.");
  if (Array.isArray(raw)) {
    const content = raw.slice(page * size, (page + 1) * size);
    const totalElements = raw.length;
    const totalPages = Math.ceil(totalElements / size);
    return { ...response.data, data: {
      content, number: page, size, totalElements, totalPages,
      first: page === 0, last: page + 1 >= totalPages,
    } };
  }
  if (!Array.isArray(raw?.content) || !Number.isSafeInteger(raw.totalElements)
      || !Number.isSafeInteger(raw.totalPages)) throw new Error("전문가 목록 응답을 확인할 수 없습니다.");
  return response.data as { success: boolean; data: AdminExpertPage };
};

export const getExpertDetail = async (userId: number) => {
  const response = await userInstance.get(`/admin/experts/${userId}`);
  return response.data;
};

export const getExpertCertificates = async (userId: number) => {
  const response = await userInstance.get(
    `/admin/experts/${userId}/certificates`,
  );
  return response.data;
};

export const getExpertBusinessInfo = async (userId: number) => {
  const response = await userInstance.get(
    `/admin/experts/${userId}/business-registration-info`,
  );
  return response.data;
};

export async function getExpertDocumentVerification(
  detail: AdminExpertDetail,
  fileId: number,
  signal: AbortSignal,
): Promise<AdminDocumentVerification> {
  if (!Number.isSafeInteger(fileId) || fileId <= 0) throw new Error("서류 파일 ID를 확인할 수 없습니다.");
  const expectedVersion = requireReviewVersion(detail);
  const response = await userInstance.get(`/admin/experts/${detail.userId}/files/${fileId}/document-verification`, {
    params: { expectedVersion },
    signal,
  });
  const result = adminExpertData<AdminDocumentVerification>(response.data);
  if (result?.userId !== detail.userId || result.fileId !== fileId || result.reviewVersion !== expectedVersion
      || !Number.isSafeInteger(result.ocrRevision) || result.ocrRevision < 0
      || !["BUSINESS_REGISTRATION", "CERTIFICATE"].includes(result.documentType)
      || !["NOT_RUN", "RUNNING", "SUCCEEDED", "EMPTY", "FAILED"].includes(result.ocrStatus)
      || !["REVIEW_REQUIRED", "NO_DISCREPANCY_FOUND", "INSUFFICIENT_EVIDENCE"].includes(result.overallStatus)
      || result.requiresHumanReview !== true || !Array.isArray(result.fields)) {
    throw new Error("문서 분석 응답이 현재 심사본과 일치하지 않습니다.");
  }
  return result;
}

export async function requestExpertDocumentAiAssist(
  detail: AdminExpertDetail,
  fileId: number,
): Promise<AdminAiDocumentAnalysis> {
  if (!Number.isSafeInteger(fileId) || fileId <= 0) throw new Error("서류 파일 ID를 확인할 수 없습니다.");
  const expectedVersion = requireReviewVersion(detail);
  const response = await userInstance.post(
    `/admin/experts/${detail.userId}/files/${fileId}/document-verification/ai-assist`,
    null,
    { params: { expectedVersion } },
  );
  const result = adminExpertData<AdminAiDocumentAnalysis>(response.data);
  if (result?.userId !== detail.userId || result.fileId !== fileId || result.reviewVersion !== expectedVersion
      || !Number.isSafeInteger(result.ocrRevision) || result.ocrRevision < 0
      || !["NOT_CONFIGURED", "NOT_NEEDED", "INPUT_TOO_LARGE", "COMPLETED", "FAILED"].includes(result.status)
      || !Array.isArray(result.fields)) {
    throw new Error("AI 보조 분석 응답이 현재 심사본과 일치하지 않습니다.");
  }
  return result;
}

export type AdminReviewDecision = "APPROVED" | "REJECTED";
const deciding = new Set<number>();

export async function updateExpertVerificationStatus(
  detail: AdminExpertDetail, decision: AdminReviewDecision, rejectReason = "",
) {
  const body = buildReviewDecision(detail, decision, rejectReason);
  if (deciding.has(detail.userId)) throw new Error("이미 심사 결과를 저장하고 있습니다.");
  deciding.add(detail.userId);
  try {
    const response = await userInstance.patch(`/admin/experts/${detail.userId}/verification-status`, body);
    const saved = adminExpertData<AdminExpertDetail>(response.data);
    if (saved?.userId !== detail.userId || saved.expertProfileId !== detail.expertProfileId
        || saved.reviewVersion !== body.expectedVersion || saved.verificationStatus !== decision) {
      throw new Error("서버의 심사 결과를 확인할 수 없습니다.");
    }
    return saved;
  } finally {
    deciding.delete(detail.userId);
  }
}

export const getExpertListExcel = async (filters: { status?: AdminExpertSummary["verificationStatus"] | "ALL"; keyword?: string } = {}) => {
  const params: Record<string, string> = {};
  if (filters.status && filters.status !== "ALL") params.status = filters.status;
  if (filters.keyword?.trim()) params.keyword = filters.keyword.trim();
  return userInstance.get<Blob>("/admin/excel/experts", { params, responseType: "blob" });
};

const documentTypes = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" } as const;
export type ReviewDocumentType = keyof typeof documentTypes;

function documentFilename(disposition: string, fallback: string) {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  let name = /filename="([^"]+)"/i.exec(disposition)?.[1];
  if (encoded) {
    try { name = decodeURIComponent(encoded.trim()); } catch { /* use fallback filename */ }
  }
  return name?.replace(/[\\/\u0000-\u001f\u007f]/g, "_").replace(/^\.+/, "").trim() || fallback;
}

export async function downloadReviewDocument(detail: AdminExpertDetail, fileId: number, signal: AbortSignal) {
  const expectedVersion = requireReviewVersion(detail);
  if (!Number.isSafeInteger(fileId) || fileId <= 0) throw new Error("서류 파일 ID를 확인할 수 없습니다.");
  const response = await userInstance.get<Blob>(`/admin/experts/${detail.userId}/files/${fileId}/download`, {
    params: { expectedVersion }, responseType: "blob", signal,
  });
  const contentType = String(response.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(documentTypes, contentType) || !(response.data instanceof Blob) || !response.data.size) {
    throw new Error("PDF, JPEG 또는 PNG 원본 응답을 확인하지 못했습니다.");
  }
  const mime = contentType as ReviewDocumentType;
  return {
    blob: response.data.slice(0, response.data.size, mime),
    mime,
    filename: documentFilename(String(response.headers["content-disposition"] ?? ""), `제출서류-${fileId}.${documentTypes[mime]}`),
  };
}

export interface AdminReviewEvent {
  id: number;
  adminId?: number | null;
  actionType: string;
  createdAt?: string | null;
}

export async function getExpertReviewHistory(userId: number, page = 0, signal?: AbortSignal) {
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error("전문가 ID를 확인할 수 없습니다.");
  const response = await userInstance.get(`/admin/experts/${userId}/verification-history`, {
    params: { page, size: 20 }, signal,
  });
  const result = adminExpertData<{ content: AdminReviewEvent[]; totalPages: number }>(response.data);
  if (!Array.isArray(result?.content) || !Number.isSafeInteger(result.totalPages) || result.totalPages < 0) {
    throw new Error("심사 이력 응답을 확인하지 못했습니다.");
  }
  return {
    totalPages: result.totalPages,
    content: result.content.map(event => {
      if (!event || !Number.isSafeInteger(event.id) || typeof event.actionType !== "string") {
        throw new Error("심사 이력 항목을 확인하지 못했습니다.");
      }
      return {
        id: event.id,
        actionType: event.actionType,
        adminId: Number.isSafeInteger(event.adminId) ? event.adminId : null,
        createdAt: typeof event.createdAt === "string" ? event.createdAt : null,
      };
    }),
  };
}
