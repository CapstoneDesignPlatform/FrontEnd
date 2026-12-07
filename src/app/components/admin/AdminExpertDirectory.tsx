import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { getExpertList, getExpertListExcel, type AdminExpertSummary } from "../../../api/admin/expertApi";
import { describeAdminExpertError } from "../../../api/admin/adminReview";
import { AdminExpertStatistics } from "./AdminExpertStatistics";

type Filter = "ALL" | AdminExpertSummary["verificationStatus"];
const statusLabel: Record<AdminExpertSummary["verificationStatus"], string> = {
  NOT_SUBMITTED: "미신청", PENDING: "심사 대기", APPROVED: "승인", REJECTED: "반려",
};
const statusStyle: Record<AdminExpertSummary["verificationStatus"], string> = {
  NOT_SUBMITTED: "bg-gray-100 text-gray-600", PENDING: "bg-amber-100 text-amber-700",
  APPROVED: "bg-green-100 text-green-700", REJECTED: "bg-red-100 text-red-700",
};
const gradeLabel: Record<string, string> = { BUSINESS: "비즈니스", SPECIAL: "스페셜", PREMIUM: "프리미엄" };
const date = (value?: string | null) => value ? value.slice(0, 10) : "-";

export function AdminExpertDirectory({ summary = false }: { summary?: boolean }) {
  const [status, setStatus] = useState<Filter>("ALL");
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState<AdminExpertSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setRows([]);
    setTotal(0);
    setTotalPages(0);
    getExpertList(page, 20, { status, keyword: query })
      .then(({ data }) => {
        if (!active) return;
        setRows(data.content);
        setTotal(data.totalElements);
        setTotalPages(data.totalPages);
      })
      .catch(reason => { if (active) setError(describeAdminExpertError(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, status, query, attempt]);

  const counts = useMemo(() => Object.fromEntries(
    (["NOT_SUBMITTED", "PENDING", "APPROVED", "REJECTED"] as const)
      .map(value => [value, rows.filter(row => row.verificationStatus === value).length]),
  ) as Record<AdminExpertSummary["verificationStatus"], number>, [rows]);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(0);
    setQuery(keyword.trim());
  };
  const exportList = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const response = await getExpertListExcel({ status, keyword: query });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `전문가목록_${new Date().toISOString().slice(0, 10)}.xlsx`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(describeAdminExpertError(reason));
    } finally { setExporting(false); }
  };

  return <section className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-bold">전문가 회원 관리</h1><p className="mt-1 text-xs text-gray-500">백엔드 검색 결과 총 {total}명</p></div>
      <Button size="sm" variant="outline" disabled={exporting} onClick={exportList}><Download className="mr-1 h-3 w-3" />{exporting ? "내보내는 중…" : "현재 조건 Excel"}</Button>
    </header>

    {summary && <>
      <AdminExpertStatistics />
      <section aria-label="현재 목록 조회 범위 통계" className="space-y-2">
        <h2 className="text-sm font-semibold text-gray-700">현재 목록 범위 <span className="font-normal text-gray-500">· 검색 결과 전체 {total}명 / 현재 페이지 {rows.length}명</span></h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(["NOT_SUBMITTED", "PENDING", "APPROVED", "REJECTED"] as const).map(key => <div key={key} className="rounded-lg border bg-gray-50 px-4 py-3"><p className="text-xs text-gray-500">현재 페이지 {statusLabel[key]}</p><strong className="text-xl font-semibold">{counts[key]}명</strong></div>)}
        </div>
      </section>
    </>}

    <div className="flex flex-wrap items-center gap-2 rounded border bg-gray-50 p-3">
      <span className="text-xs font-medium">심사 상태</span>
      {(["ALL", "NOT_SUBMITTED", "PENDING", "APPROVED", "REJECTED"] as const).map(value => <button key={value} type="button" onClick={() => { setStatus(value); setPage(0); }} className={`rounded border px-2 py-1 text-xs ${status === value ? "border-teal-600 bg-teal-600 text-white" : "border-gray-300 bg-white text-gray-700"}`}>{value === "ALL" ? "전체" : statusLabel[value]}</button>)}
      <form onSubmit={submitSearch} className="ml-auto flex gap-2">
        <Input aria-label="이름, 이메일, 연락처, 전문분야 검색" placeholder="이름·이메일·연락처·전문분야" value={keyword} onChange={event => setKeyword(event.target.value)} className="h-8 w-64 text-xs" />
        <Button size="sm" type="submit">검색</Button>
      </form>
    </div>

    {error && <div role="alert" className="flex items-center justify-between rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700"><span>{error}</span><Button variant="outline" size="sm" onClick={() => setAttempt(value => value + 1)}>다시 조회</Button></div>}
    <div className="overflow-x-auto rounded border">
      <table className="w-full border-collapse text-xs">
        <thead className="bg-gray-100"><tr>{["사용자 ID", "전문가", "회사/상호", "대표자", "연락처", "이메일", "전문분야", "사업자번호", "회원 등급", "신청일", "마감일", "상태", "서류", "상세"].map(label => <th key={label} className="whitespace-nowrap border-b px-2 py-2 text-left">{label}</th>)}</tr></thead>
        <tbody>
          {loading ? <tr><td colSpan={14} className="py-12 text-center text-gray-500">전문가 목록을 불러오는 중…</td></tr>
            : !error && rows.length === 0 ? <tr><td colSpan={14} className="py-12 text-center text-gray-500">검색 결과가 없습니다.</td></tr>
              : rows.map((row, index) => <tr key={row.userId} className={index % 2 ? "bg-gray-50" : "bg-white"}>
                <td className="border-b px-2 py-2 font-mono">{row.userId}</td><td className="border-b px-2 py-2">{row.name || "-"}</td><td className="border-b px-2 py-2">{row.businessName || "-"}</td><td className="border-b px-2 py-2">{row.representativeName || "-"}</td><td className="border-b px-2 py-2">{row.phone || "-"}</td><td className="border-b px-2 py-2">{row.email}</td><td className="border-b px-2 py-2">{row.expertField || "-"}</td><td className="border-b px-2 py-2 font-mono">{row.businessNumber || "-"}</td><td className="border-b px-2 py-2">{row.membershipGrade ? gradeLabel[row.membershipGrade] ?? row.membershipGrade : "-"}</td><td className="border-b px-2 py-2">{date(row.appliedAt)}</td><td className="border-b px-2 py-2">{date(row.applicationDeadlineAt)}</td>
                <td className="border-b px-2 py-2"><span className={`rounded px-1.5 py-1 ${statusStyle[row.verificationStatus]}`}>{statusLabel[row.verificationStatus]}</span></td><td className="border-b px-2 py-2">{row.certificates?.length ?? 0} + {row.businessNumber ? 1 : 0}</td><td className="border-b px-2 py-2"><Link className="whitespace-nowrap text-teal-700 hover:underline" to={row.verificationStatus === "PENDING" ? `/admin/experts/approval/${row.userId}` : `/admin/experts/detail/${row.userId}`}>상세 보기</Link></td>
              </tr>)}
        </tbody>
      </table>
    </div>
    <footer className="flex items-center justify-between text-sm"><span>{totalPages ? `${page + 1} / ${totalPages} 페이지 · ${total}명` : "0 페이지"}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 0 || loading} onClick={() => setPage(value => value - 1)}>이전</Button><Button variant="outline" size="sm" disabled={page + 1 >= totalPages || loading} onClick={() => setPage(value => value + 1)}>다음</Button></div></footer>
  </section>;
}
