import type { AdminExpertDetail, AdminExpertCertificate, AdminExpertBusinessInfo, AdminReviewDecision } from "./expertApi";

export interface AdminReview {
  detail: AdminExpertDetail;
  certificates: AdminExpertCertificate[];
  business: AdminExpertBusinessInfo;
}
interface ReviewSources {
  getExpertDetail(id: number): Promise<unknown>;
  getExpertCertificates(id: number): Promise<unknown>;
  getExpertBusinessInfo(id: number): Promise<unknown>;
}
const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const positiveId = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
export function adminExpertRequestStatus(error: unknown) {
  return record(error) && record(error.response) && typeof error.response.status === "number"
    ? error.response.status : undefined;
}

export function describeAdminExpertError(error: unknown) {
  switch (adminExpertRequestStatus(error)) {
    case 401: return "관리자 로그인이 만료되었습니다. 다시 로그인해 주세요.";
    case 403: return "전문가 심사 정보를 조회할 관리자 권한이 없습니다.";
    case 404: return "전문가 또는 사업자등록 정보를 찾을 수 없습니다.";
    case 409: return "전문가 정보에 충돌이 발생했습니다. 최신 심사 정보를 다시 조회해 주세요.";
    default: return "전문가 정보를 확인하지 못했습니다. 다시 조회해 주세요.";
  }
}
export function parseReviewUserId(value: string | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return positiveId(id) ? id : null;
}
export function adminExpertData<T = unknown>(response: unknown): T {
  if (!record(response) || response.success !== true || !("data" in response)) throw new Error("심사 조회 실패");
  return response.data as T;
}

export function reviewVersionIsCurrent(detail: AdminExpertDetail) {
  return positiveId(detail.userId) && positiveId(detail.reviewVersion) && detail.reviewDocumentsCurrent === true;
}

export function requireReviewVersion(detail: AdminExpertDetail) {
  if (!reviewVersionIsCurrent(detail)) throw new Error("현재 제출본의 버전을 확인할 수 없습니다.");
  return detail.reviewVersion!;
}

export function hasConfirmedReviewDocuments(review: AdminReview, confirmed: ReadonlySet<number>) {
  return review.detail.verificationStatus === "PENDING" && reviewVersionIsCurrent(review.detail)
    && review.certificates.length > 0 && confirmed.has(review.business.fileId)
    && review.certificates.every(item => confirmed.has(item.fileId));
}

export function buildReviewDecision(detail: AdminExpertDetail, decision: AdminReviewDecision, rejectReason: string) {
  const expectedVersion = requireReviewVersion(detail);
  if (detail.verificationStatus !== "PENDING" || (decision !== "APPROVED" && decision !== "REJECTED")) {
    throw new Error("승인 대기 중인 신청만 심사할 수 있습니다.");
  }
  if (decision === "APPROVED") return { verificationStatus: decision, expectedVersion };
  const reason = rejectReason.trim();
  if (!reason || reason.length > 500) throw new Error("반려 사유를 1~500자로 입력해 주세요.");
  return { verificationStatus: decision, expectedVersion, rejectReason: reason };
}
export async function loadAdminReview(userId: number, sources: ReviewSources): Promise<AdminReview> {
  if (!positiveId(userId)) throw new Error("잘못된 사용자 ID");
  const responses = await Promise.all([sources.getExpertDetail(userId), sources.getExpertCertificates(userId), sources.getExpertBusinessInfo(userId)]);
  const [detail, certificates, business] = responses.map(response => adminExpertData(response));
  if (!record(detail) || detail.userId !== userId || !positiveId(detail.expertProfileId) || typeof detail.email !== "string" || !detail.email.trim() || !["NOT_SUBMITTED", "PENDING", "APPROVED", "REJECTED"].includes(String(detail.verificationStatus))) throw new Error("신청자 정보 불일치");
  if (!Array.isArray(certificates) || certificates.some(c => !record(c) || !positiveId(c.certificateId) || !positiveId(c.fileId)) || new Set(certificates.map(c => c.certificateId)).size !== certificates.length) throw new Error("자격증 정보 오류");
  if (!record(business) || !positiveId(business.businessRegistrationInfoId) || !positiveId(business.fileId)) throw new Error("사업자등록 정보 오류");
  return { detail, certificates, business } as unknown as AdminReview;
}
