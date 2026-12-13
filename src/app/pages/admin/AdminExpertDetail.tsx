import { adminText } from "../../utils/adminDisplay";
import { useParams, Link } from "react-router-dom";
import { Download, ArrowLeft } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useState, useEffect } from "react";
import { downloadExpertDetailExcel } from "../../../api/admin/excelApi";
import { adminExpertRequestStatus, describeAdminExpertError, parseReviewUserId } from "../../../api/admin/adminReview";
import { AdminReviewDocument } from "../../components/admin/AdminReviewDocument";
import { AdminDocumentVerification } from "../../components/admin/AdminDocumentVerification";
import { AdminReviewHistory } from "../../components/admin/AdminReviewHistory";
import {
  getExpertDetail,
  getExpertCertificates,
  getExpertBusinessInfo,
} from "../../../api/admin/expertApi";
import type {
  AdminExpertDetail as ExpertDetailType,
  AdminExpertCertificate,
  AdminExpertBusinessInfo,
} from "../../../api/admin/expertApi";

export function AdminExpertDetail() {
  const { id } = useParams();
  return <DetailScreen key={id} id={id} />;
}

function DetailScreen({ id }: { id?: string }) {
  const userId = parseReviewUserId(id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  const [historyRefresh, setHistoryRefresh] = useState(0);

  const [apiDetail, setApiDetail] = useState<ExpertDetailType | null>(null);
  const [apiCertificates, setApiCertificates] = useState<
    AdminExpertCertificate[]
  >([]);
  const [apiBusinessInfo, setApiBusinessInfo] =
    useState<AdminExpertBusinessInfo | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    if (userId === null) {
      setError("유효하지 않은 전문가 ID입니다.");
      setLoading(false);
      return;
    }
    Promise.all([
      getExpertDetail(userId),
      getExpertCertificates(userId),
      getExpertBusinessInfo(userId).catch((reason) => {
        if (adminExpertRequestStatus(reason) === 404) return null;
        throw reason;
      }),
    ])
      .then(([detailRes, certRes, bizRes]) => {
        if (!active) return;
        if (detailRes.success !== true || detailRes.data?.userId !== userId || certRes.success !== true
          || !Array.isArray(certRes.data) || (bizRes !== null && (bizRes.success !== true || !bizRes.data))) {
          throw new Error("전문가 상세 응답을 확인할 수 없습니다.");
        }
        setApiDetail(detailRes.data);
        setApiCertificates(certRes.data);
        setApiBusinessInfo(bizRes?.data ?? null);
      })
      .catch((reason) => { if (active) setError(describeAdminExpertError(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, attempt]);

  if (error) return <div role="alert" className="space-y-3 p-4 text-sm">
    <p>{error}</p>
    {userId !== null && <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>다시 조회</Button>}
  </div>;
  if (loading || !apiDetail || apiDetail.userId !== userId) return <p role="status" className="p-4 text-sm">전문가 정보를 불러오는 중입니다.</p>;

  const statusLabelMap: Record<string, string> = {
    APPROVED: "정상",
    PENDING: "승인대기",
    REJECTED: "반려",
    NOT_SUBMITTED: "미신청",
  };

  const currentStatus = apiDetail
    ? (statusLabelMap[apiDetail.verificationStatus] ??
      apiDetail.verificationStatus)
    : "-";

  const statusBadgeClass: Record<string, string> = {
    정상: "bg-green-100 text-green-700",
    승인대기: "bg-amber-100 text-amber-700",
    반려: "bg-red-100 text-red-700",
    미신청: "bg-gray-100 text-gray-600",
  };

  const attachments = [
    ...apiCertificates.map((c) => ({
      name: `${c.certificateName || c.certificateTypeCode || "자격증"} · 파일 ID ${c.fileId}`,
      type: "자격증",
      size: null,
      fileId: c.fileId,
    })),
    ...(apiBusinessInfo
      ? [
          {
            name: apiBusinessInfo.fileName || `파일 ID ${apiBusinessInfo.fileId}`,
            type: "사업자등록증",
            size: apiBusinessInfo.fileSize != null ? `${(apiBusinessInfo.fileSize / 1024).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} KB` : null,
            fileId: apiBusinessInfo.fileId,
          },
        ]
      : []),
  ];

  const handleExport = () => downloadExpertDetailExcel(userId);
  const reloadConflictedReview = () => {
    setApiDetail(null);
    setLoading(true);
    setNotice("제출본이 변경되었습니다. 새로 조회한 서류를 확인해 주세요.");
    setAttempt(value => value + 1);
  };

  return (
    <div className="space-y-4">
      {notice && <p role="status" className="rounded-lg border p-3 text-sm">{notice}</p>}
      {/* 헤더 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/admin/experts/list">
              <ArrowLeft className="h-4 w-4 mr-1" />
              전문가 목록으로
            </Link>
          </Button>
          <h1 className="text-xl font-bold">
            {adminText(apiDetail.name)} 전문가 회원카드
          </h1>
          <span
            className={`px-2 py-0.5 rounded text-xs font-medium ${statusBadgeClass[currentStatus] ?? "bg-gray-100 text-gray-600"}`}
          >
            {currentStatus}
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="gap-1 text-xs"
          onClick={handleExport}
        >
          <Download className="h-3 w-3" />
          Excel 다운로드
        </Button>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1 rounded border bg-white p-3 text-sm">
        {apiDetail.appliedAt && <span>신청일 {apiDetail.appliedAt.replace("T", " ")}</span>}
        {apiDetail.reviewedAt && <span>심사일 {apiDetail.reviewedAt.replace("T", " ")}</span>}
        {apiDetail.verificationStatus === "REJECTED" && apiDetail.rejectedReason && (
          <p className="basis-full whitespace-pre-wrap break-words">반려 사유: {apiDetail.rejectedReason}</p>
        )}
      </div>
      {/* 기본 정보 요약 */}
      <DetailTable rows={[
        ["이름", apiDetail.name], ["신청일", apiDetail.appliedAt?.slice(0, 10)],
        ["이메일", apiDetail.email], ["휴대전화", apiDetail.phone],
        ["전문분야", apiDetail.expertField], ["상호", apiBusinessInfo?.companyName],
        ["대표자명", apiBusinessInfo?.representativeName], ["사업자등록번호", apiBusinessInfo?.businessNumber],
        ["개업일", apiBusinessInfo?.openingDate], ["프로필 등록일", apiDetail.createdAt?.slice(0, 10)],
        ["회원등급", apiBusinessInfo?.membershipGrade ? ({ BUSINESS: "비즈니스", SPECIAL: "스페셜", PREMIUM: "프리미엄" } as Record<string, string>)[apiBusinessInfo.membershipGrade] || apiBusinessInfo.membershipGrade : null],
        ["경력", apiBusinessInfo?.experienceYears != null ? `${apiBusinessInfo.experienceYears}년` : null],
        ["선정 횟수", apiBusinessInfo?.selectedCount != null ? `${apiBusinessInfo.selectedCount}회` : null],
        ["인증일", apiDetail.verifiedAt?.slice(0, 10)],
      ]} />

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <section className="space-y-3" aria-labelledby="expert-certificates-title">
            <h2 id="expert-certificates-title" className="text-sm font-semibold">전문가 인증 정보 ({apiCertificates.length}건)</h2>
            {apiCertificates.length === 0 ? <p className="rounded border bg-white p-4 text-xs text-gray-500">등록된 자격증이 없습니다.</p>
              : apiCertificates.map(certificate => <DetailTable key={certificate.certificateId} rows={[
                ["면허 종류", certificate.certificateName || certificate.certificateTypeCode],
                ["면허 번호", certificate.certificateNumber],
                ["소유자명", certificate.ownerName], ["발급일", certificate.issueDate],
                ["만료일", certificate.expiryDate], ["서류 등록일", certificate.createdAt?.slice(0, 10)],
              ]} />)}
          </section>

          {/* 첨부 서류 */}
          <div className="border border-gray-300 rounded overflow-hidden">
            <div className="bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 border-b border-gray-300">
              첨부 서류 (총 {attachments.length}개)
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  {["파일 정보", "종류", "다운로드"].map(
                    (h) => (
                      <th
                        key={h}
                        className="border-b border-r border-gray-300 px-2 py-1.5 text-left font-semibold text-gray-700 whitespace-nowrap last:border-r-0"
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {attachments.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="text-center py-4 text-gray-400">
                      첨부파일 없음
                    </td>
                  </tr>
                ) : (
                  attachments.map((f, i) => (
                    <tr
                      key={i}
                      className={i % 2 === 1 ? "bg-gray-50" : "bg-white"}
                    >
                      <td className="border-b border-r border-gray-200 px-2 py-1">
                        {f.name}
                        {f.size && <span className="ml-2 text-gray-500">{f.size}</span>}
                      </td>
                      <td className="border-b border-r border-gray-200 px-2 py-1 whitespace-nowrap">
                        {f.type}
                      </td>
                      <td className="border-b border-gray-200 px-2 py-1">
                        <AdminReviewDocument key={`${f.fileId}:${apiDetail.reviewVersion}`}
                          detail={apiDetail} fileId={f.fileId} onConflict={reloadConflictedReview}
                          onAccess={() => setHistoryRefresh(v => v + 1)} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="space-y-3">
            {attachments.map((file) => <AdminDocumentVerification
              key={`${file.fileId}:${apiDetail.reviewVersion}`}
              detail={apiDetail}
              fileId={file.fileId}
              onConflict={reloadConflictedReview}
            />)}
          </div>
        </div>

      </div>
      <AdminReviewHistory userId={apiDetail.userId} refresh={historyRefresh} />
    </div>
  );
}

function DetailTable({ rows }: { rows: Array<[string, string | number | null | undefined]> }) {
  return <div className="overflow-x-auto rounded border border-gray-300">
    <table className="w-full border-collapse text-xs"><tbody>
      {Array.from({ length: Math.ceil(rows.length / 2) }, (_, index) => <tr key={index} className={index % 2 ? "bg-white" : "bg-gray-50"}>
        {rows.slice(index * 2, index * 2 + 2).map(([label, value]) => <InfoCells key={label} label={label} value={value} />)}
      </tr>)}
    </tbody></table>
  </div>;
}

function InfoCells({ label, value }: { label: string; value: string | number | null | undefined }) {
  return <>
    <th scope="row" className="w-24 whitespace-nowrap border-b border-r border-gray-300 px-3 py-1.5 text-left font-semibold text-gray-600">{label}</th>
    <td className="break-words border-b border-r border-gray-300 px-3 py-1.5 last:border-r-0">{adminText(value)}</td>
  </>;
}
