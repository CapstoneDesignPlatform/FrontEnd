import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { ADMIN_EXPERT_STATISTICS_REFRESH_EVENT, getExpertDetail, getExpertCertificates, getExpertBusinessInfo, updateExpertVerificationStatus, type AdminReviewDecision } from "../../../api/admin/expertApi";
import { adminExpertRequestStatus, describeAdminExpertError, hasConfirmedReviewDocuments, loadAdminReview, parseReviewUserId, reviewVersionIsCurrent } from "../../../api/admin/adminReview";
import type { AdminReview } from "../../../api/admin/adminReview";
import { AdminReviewDocument } from "../../components/admin/AdminReviewDocument";
import { AdminDocumentVerification } from "../../components/admin/AdminDocumentVerification";
import { AdminReviewHistory } from "../../components/admin/AdminReviewHistory";
import { useAsyncAction } from "../../hooks/useAsyncAction";

const statusLabels: Record<string, string> = {
  NOT_SUBMITTED: "미신청", PENDING: "승인 대기", APPROVED: "승인 완료", REJECTED: "반려",
};
const display = (value: unknown) => value === null || value === undefined || value === "" ? "미등록" : String(value);

export function AdminExpertApproval() {
  const { id } = useParams();
  return <ApprovalScreen key={id} id={id} />;
}

function ApprovalScreen({ id }: { id?: string }) {
  const userId = parseReviewUserId(id);
  const [review, setReview] = useState<AdminReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [confirmed, setConfirmed] = useState<ReadonlySet<number>>(() => new Set());
  const [rejectReason, setRejectReason] = useState("");
  const currentRoute = useRef(id);
  currentRoute.current = id;
  useEffect(() => {
    currentRoute.current = id;
    return () => { currentRoute.current = undefined; };
  }, [id]);

  useEffect(() => {
    let active = true;
    setReview(null);
    setError("");
    setLoading(true);
    if (userId === null) {
      setError("유효하지 않은 전문가 ID입니다.");
      setLoading(false);
      return;
    }
    loadAdminReview(userId, { getExpertDetail, getExpertCertificates, getExpertBusinessInfo })
      .then((data) => { if (active) setReview(data); })
      .catch((reason) => { if (active) setError(describeAdminExpertError(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, attempt]);

  const ready = !loading && !error && review?.detail.userId === userId;
  const refreshHistory = () => setHistoryRefresh(v => v + 1);
  const refreshReview = (message: string) => {
    setReview(null);
    setLoading(true);
    setConfirmed(new Set());
    setRejectReason("");
    setNotice(message);
    setAttempt(v => v + 1);
  };
  const conflict = () => refreshReview("제출본 또는 심사 상태가 변경되어 최신 자료를 다시 조회합니다. 원본을 다시 확인해 주세요.");
  const { isPending: deciding, run: saveDecision } = useAsyncAction(updateExpertVerificationStatus, {
    onSuccess: saved => {
      window.dispatchEvent(new Event(ADMIN_EXPERT_STATISTICS_REFRESH_EVENT));
      refreshReview(saved.verificationStatus === "APPROVED" ? "승인 결과를 저장했습니다." : "반려 결과를 저장했습니다.");
    },
    onError: reason => {
      switch (adminExpertRequestStatus(reason)) {
        case 409: conflict(); break;
        case 400: setNotice("심사 요청의 입력값을 확인해 주세요."); break;
        case 401:
        case 403:
        case 404: refreshReview(describeAdminExpertError(reason)); break;
        default: refreshReview("심사 요청 결과를 확인하지 못했습니다. 최신 심사 상태를 다시 조회합니다.");
      }
    },
  });
  const canDecide = ready && !!review && hasConfirmedReviewDocuments(review, confirmed);
  const decide = (decision: AdminReviewDecision) => {
    if (!canDecide || !review || deciding) return;
    setNotice("");
    void saveDecision(review.detail, decision, rejectReason);
  };
  const confirmDocument = (fileId: number, checked: boolean) => setConfirmed(current => {
    const next = new Set(current);
    if (checked) next.add(fileId);
    else next.delete(fileId);
    return next;
  });
  const exportReview = async () => {
    if (!ready || !review || exporting) return;
    const route = id;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      if (currentRoute.current !== route) return;
      const wb = XLSX.utils.book_new();
      const { detail, certificates, business } = review;
      const rows = [
        ["항목", "내용"], ["사용자 ID", detail.userId], ["전문가 프로필 ID", detail.expertProfileId],
        ["이름", display(detail.name)], ["휴대전화", display(detail.phone)],
        ["이메일", detail.email], ["전문분야", display(detail.expertField)],
        ["인증 상태", statusLabels[detail.verificationStatus]], ["프로필 등록일", display(detail.createdAt)],
        ["프로필 수정일", display(detail.updatedAt)], ["상호명", display(business.companyName)],
        ["대표자명", display(business.representativeName)], ["사업자등록번호", display(business.businessNumber)],
        ["개업일", display(business.openingDate)], ["사업자등록증 파일 ID", business.fileId],
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "신청자정보");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ["자격증 ID", "파일 ID", "소유자명", "자격증 종류 코드", "자격증 번호", "발급일", "만료일", "등록일"],
        ...certificates.map(c => [c.certificateId, c.fileId, display(c.ownerName), display(c.certificateTypeCode), display(c.certificateNumber), display(c.issueDate), display(c.expiryDate), display(c.createdAt)]),
      ]), "자격증정보");
      XLSX.writeFile(wb, `전문가심사_${detail.userId}.xlsx`);
    } catch {
      toast.error("엑셀 파일을 생성하지 못했습니다.");
    } finally { setExporting(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="ghost" size="sm"><Link to="/admin/experts"><ArrowLeft className="h-4 w-4" />전문가 관리로</Link></Button>
          <h1 className="text-xl font-semibold">전문가 인증 심사</h1>
        </div>
        <Button variant="outline" onClick={exportReview} disabled={!ready || exporting}><Download className="h-4 w-4" />{exporting ? "엑셀 생성 중" : "Excel 다운로드"}</Button>
      </div>
      {notice && <p role="status" className="rounded-lg border p-3 text-sm">{notice}</p>}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{error}</p>
          {userId !== null && <Button className="mt-3" variant="outline" onClick={() => setAttempt(v => v + 1)}>다시 불러오기</Button>}
        </div>
      ) : !ready ? <p role="status" className="p-4 text-sm text-slate-500">심사 정보를 불러오는 중입니다.</p> : null}
      {ready && review && <>
        <Card>
          <CardHeader><CardTitle>{review.detail.email} · {statusLabels[review.detail.verificationStatus]}</CardTitle></CardHeader>
          <CardContent>
            <InfoRows rows={[
              ["사용자 ID", review.detail.userId], ["전문가 프로필 ID", review.detail.expertProfileId],
              ["이름", review.detail.name], ["휴대전화", review.detail.phone],
              ["이메일", review.detail.email], ["전문분야", review.detail.expertField],
              ["프로필 등록일", review.detail.createdAt], ["프로필 수정일", review.detail.updatedAt],
              ["신청일", review.detail.appliedAt], ["심사일", review.detail.reviewedAt],
              ["제출 버전", review.detail.reviewVersion],
              ...(review.detail.verificationStatus === "REJECTED" ? [["반려 사유", review.detail.rejectedReason] as [string, unknown]] : []),
            ]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>자격증 정보 ({review.certificates.length}건)</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {review.certificates.length === 0 && <p className="text-sm text-amber-700">등록된 자격증이 없습니다. 심사에 필요한 서류를 확인할 수 없습니다.</p>}
            {review.certificates.map(c => <div key={`${c.certificateId}:${c.fileId}:${review.detail.reviewVersion}`} className="rounded-md border p-3">
              <InfoRows rows={[["자격증 ID", c.certificateId], ["소유자명", c.ownerName], ["면허 종류", c.certificateName || c.certificateTypeCode], ["자격증 번호", c.certificateNumber], ["발급일", c.issueDate], ["만료일", c.expiryDate], ["등록일", c.createdAt], ["첨부 파일 ID", c.fileId]]} />
              <AdminReviewDocument detail={review.detail} fileId={c.fileId} onAccess={refreshHistory} onConflict={conflict}
                onConfirm={review.detail.verificationStatus === "PENDING" ? confirmDocument : undefined} disabled={deciding} />
              <AdminDocumentVerification key={`${c.fileId}:${review.detail.reviewVersion}`} detail={review.detail} fileId={c.fileId} onConflict={conflict} />
            </div>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>사업자등록 정보</CardTitle></CardHeader>
          <CardContent>
            <InfoRows rows={[["상호명", review.business.companyName], ["대표자명", review.business.representativeName], ["사업자등록번호", review.business.businessNumber], ["개업일", review.business.openingDate], ["등록일", review.business.createdAt], ["수정일", review.business.updatedAt], ["첨부 파일 ID", review.business.fileId]]} />
            <AdminReviewDocument key={`${review.business.fileId}:${review.detail.reviewVersion}`}
              detail={review.detail} fileId={review.business.fileId} onAccess={refreshHistory} onConflict={conflict}
              onConfirm={review.detail.verificationStatus === "PENDING" ? confirmDocument : undefined} disabled={deciding} />
            <AdminDocumentVerification key={`${review.business.fileId}:${review.detail.reviewVersion}`} detail={review.detail} fileId={review.business.fileId} onConflict={conflict} />
          </CardContent>
        </Card>
        {review.detail.verificationStatus === "PENDING" && (
          <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p>{reviewVersionIsCurrent(review.detail) ? "자격증과 사업자등록증 원본을 모두 열어 내용을 확인해 주세요." : "심사할 수 있는 최신 제출본이 없습니다."}</p>
            <label className="block space-y-1">
              <span>반려 사유 (최대 500자)</span>
              <textarea className="block w-full rounded-md border bg-white p-2" rows={3} maxLength={500}
                disabled={!canDecide || deciding} value={rejectReason} onChange={event => setRejectReason(event.target.value)} />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" disabled={!canDecide || deciding} onClick={() => decide("APPROVED")}>승인</Button>
              <Button type="button" variant="outline" disabled={!canDecide || deciding || !rejectReason.trim()} onClick={() => decide("REJECTED")}>반려</Button>
              {deciding && <span role="status">심사 결과 저장 중…</span>}
            </div>
          </div>
        )}
        <AdminReviewHistory userId={review.detail.userId} refresh={historyRefresh} />
      </>}
    </div>
  );
}

function InfoRows({ rows }: { rows: Array<[string, unknown]> }) {
  return <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">{rows.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words text-slate-900">{display(value)}</dd></div>)}</dl>;
}
