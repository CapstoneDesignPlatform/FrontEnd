import { useParams, Link } from "react-router-dom";
import { Download, ArrowLeft } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useState, useEffect } from "react";
import { downloadExpertDetailExcel } from "../../../api/admin/excelApi";
import { adminExpertRequestStatus, describeAdminExpertError, parseReviewUserId } from "../../../api/admin/adminReview";
import { AdminReviewDocument } from "../../components/admin/AdminReviewDocument";
import { AdminDocumentVerification } from "../../components/admin/AdminDocumentVerification";
import { AdminReviewHistory } from "../../components/admin/AdminReviewHistory";
import { presentAdminNtsVerification } from "../../../api/admin/ntsVerificationPresentation";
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

  const cert = apiCertificates[0];
  const ntsVerification = apiBusinessInfo?.latestNtsVerification ?? null;
  const ntsPresentation = ntsVerification ? presentAdminNtsVerification(ntsVerification) : null;

  const attachments = [
    ...apiCertificates.map((c) => ({
      name: `파일 ID ${c.fileId}`,
      type: "자격증",
      size: "-",
      uploadedAt: "-",
      fileId: c.fileId,
    })),
    ...(apiBusinessInfo
      ? [
          {
            name: `파일 ID ${apiBusinessInfo.fileId}`,
            type: "사업자등록증",
            size: "-",
            uploadedAt: "-",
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
            {apiDetail.name ?? "-"} 전문가 회원카드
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
        <span>신청일 {apiDetail.appliedAt?.replace("T", " ") ?? "미제공"}</span>
        <span>심사일 {apiDetail.reviewedAt?.replace("T", " ") ?? "미제공"}</span>
        {apiDetail.verificationStatus === "REJECTED" && apiDetail.rejectedReason && (
          <p className="basis-full whitespace-pre-wrap break-words">반려 사유: {apiDetail.rejectedReason}</p>
        )}
      </div>
      {/* 기본 정보 요약 */}
      <div className="border border-gray-300 rounded overflow-hidden">
        <table className="w-full text-xs border-collapse">
          <tbody>
            <tr className="bg-gray-50">
              <td className="border-b border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600 whitespace-nowrap w-24">
                이름
              </td>
              <td className="border-b border-r border-gray-300 px-3 py-1.5">
                {apiDetail.name ?? "-"}
              </td>
              <td className="border-b border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600 whitespace-nowrap w-24">
                신청일
              </td>
              <td className="border-b border-gray-300 px-3 py-1.5">{apiDetail.appliedAt?.slice(0, 10) ?? "-"}</td>
            </tr>
            <tr className="bg-white">
              <td className="border-b border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600">
                이메일
              </td>
              <td className="border-b border-r border-gray-300 px-3 py-1.5">
                {apiDetail?.email ?? "-"}
              </td>
              <td className="border-b border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600">
                연락처
              </td>
              <td className="border-b border-gray-300 px-3 py-1.5">{apiDetail.phone ?? "-"}</td>
            </tr>
            <tr className="bg-gray-50">
              <td className="border-b border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600">
                전문분야
              </td>
              <td className="border-b border-r border-gray-300 px-3 py-1.5">
                {apiDetail?.expertField ?? "-"}
              </td>
              <td className="border-b border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600">
                상호
              </td>
              <td className="border-b border-gray-300 px-3 py-1.5">
                {apiBusinessInfo?.companyName ?? "-"}
              </td>
            </tr>
            <tr className="bg-white">
              <td className="border-b border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600">
                휴대전화
              </td>
              <td className="border-b border-r border-gray-300 px-3 py-1.5">
                -
              </td>
              <td className="border-b border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600">
                사업자번호
              </td>
              <td className="border-b border-gray-300 px-3 py-1.5 font-mono">
                {apiBusinessInfo?.businessNumber ?? "-"}
              </td>
            </tr>
            <tr className="bg-gray-50">
              <td className="border-r border-gray-300 px-3 py-1.5 font-semibold text-gray-600">
                주소
              </td>
              <td colSpan={3} className="px-3 py-1.5">
                -
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {apiBusinessInfo && <section aria-labelledby="admin-nts-title" className="space-y-2 rounded border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-nts-title" className="text-sm font-semibold text-slate-800">국세청 사업자정보 검증 이력</h2>
          {ntsVerification && <span className={`rounded px-2 py-1 text-xs ${ntsVerification.validity === "CURRENT" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
            {ntsPresentation?.validity}
          </span>}
        </div>
        {!ntsVerification || !ntsPresentation ? <p className="text-sm text-slate-600">저장된 국세청 검증 이력이 없습니다.</p> : <>
          <dl className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
            <div><dt className="text-slate-500">검증 종류</dt><dd>{ntsPresentation.operation} · {ntsVerification.kind}</dd></div>
            <div><dt className="text-slate-500">실행 상태</dt><dd>{ntsPresentation.execution} · {ntsVerification.executionStatus}</dd></div>
            <div><dt className="text-slate-500">정보 대조</dt><dd>{ntsPresentation.authenticity} · {ntsVerification.authenticity}</dd></div>
            <div><dt className="text-slate-500">사업자 상태</dt><dd>{ntsPresentation.businessState} · {ntsVerification.businessState}</dd></div>
            <div><dt className="text-slate-500">요청 시각</dt><dd>{ntsVerification.requestedAt?.replace("T", " ") ?? "-"}</dd></div>
            <div><dt className="text-slate-500">완료 시각</dt><dd>{ntsVerification.completedAt?.replace("T", " ") ?? "-"}</dd></div>
            <div><dt className="text-slate-500">문서 관계</dt><dd>파일 {ntsVerification.fileId} · OCR rev {ntsVerification.ocrRevision} · 입력 rev {ntsVerification.inputRevision}</dd></div>
            <div><dt className="text-slate-500">상태 조회</dt><dd>{ntsVerification.statusLookupPerformed ? "수행" : "미수행"}</dd></div>
          </dl>
          {ntsPresentation.failure && <p role="status" className="text-xs text-amber-800">제공자 처리 결과 코드: {ntsPresentation.failure}</p>}
          <p className="text-xs leading-5 text-slate-600">이 내용은 국세청의 사업자등록 상태 또는 입력 정보 대조 결과입니다. 제출한 PDF 원본의 위·변조를 판정하지 않으며, 전문가 승인·반려를 자동 결정하지 않습니다. 이 화면은 저장된 이력만 표시하고 국세청에 새 요청을 보내지 않습니다.</p>
        </>}
      </section>}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          {/* 전문가 인증 정보 */}
          <div className="border border-gray-300 rounded overflow-hidden">
            <div className="bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 border-b border-gray-300">
              전문가 인증 정보
            </div>
            <table className="w-full text-xs border-collapse">
              <tbody>
                <tr className="bg-white">
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600 w-28 whitespace-nowrap">
                    면허 종류
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5">
                    {cert?.certificateName ?? cert?.certificateTypeCode ?? "-"}
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600 w-28 whitespace-nowrap">
                    면허 번호
                  </td>
                  <td className="border-b border-gray-200 px-3 py-1.5 font-mono">
                    -
                  </td>
                </tr>
                <tr className="bg-gray-50">
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    발급일
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5">{cert?.issueDate ?? "-"}</td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    만료일
                  </td>
                  <td className="border-b border-gray-200 px-3 py-1.5">{cert?.expiryDate ?? "-"}</td>
                </tr>

                <tr className="bg-white">
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    직책
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5">
                    -
                  </td>
                  <td className="border-b border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    휴대전화
                  </td>
                  <td className="border-b border-gray-200 px-3 py-1.5">-</td>
                </tr>
                <tr className="bg-gray-50">
                  <td className="border-r border-gray-200 px-3 py-1.5 font-semibold text-gray-600">
                    회사 주소
                  </td>
                  <td colSpan={3} className="px-3 py-1.5">
                    -
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 소개글 */}
          <div className="border border-gray-300 rounded overflow-hidden">
            <div className="bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 border-b border-gray-300">
              소개글
            </div>
            <div className="px-3 py-2 text-xs text-gray-700 bg-white min-h-[48px]">
              -
            </div>
          </div>

          {/* 첨부 서류 */}
          <div className="border border-gray-300 rounded overflow-hidden">
            <div className="bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 border-b border-gray-300">
              첨부 서류 (총 {attachments.length}개)
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  {["파일 정보", "종류", "크기", "업로드일시", "다운로드"].map(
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
                    <td colSpan={5} className="text-center py-4 text-gray-400">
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
                      </td>
                      <td className="border-b border-r border-gray-200 px-2 py-1 whitespace-nowrap">
                        {f.type}
                      </td>
                      <td className="border-b border-r border-gray-200 px-2 py-1 whitespace-nowrap">
                        {f.size}
                      </td>
                      <td className="border-b border-r border-gray-200 px-2 py-1 whitespace-nowrap">
                        {f.uploadedAt}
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
