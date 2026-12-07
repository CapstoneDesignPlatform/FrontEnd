import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { ADMIN_EXPERT_STATISTICS_REFRESH_EVENT, getExpertStatistics, type AdminExpertStatistics } from "../../../api/admin/expertApi";
import { describeAdminExpertError } from "../../../api/admin/adminReview";

const rows = [
  { key: "notSubmittedCount", label: "미신청", bar: "bg-slate-400" },
  { key: "pendingCount", label: "심사 대기", bar: "bg-amber-500" },
  { key: "approvedCount", label: "승인", bar: "bg-emerald-600" },
  { key: "rejectedCount", label: "반려", bar: "bg-rose-600" },
] as const;

export function AdminExpertStatistics() {
  const [statistics, setStatistics] = useState<AdminExpertStatistics | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const refresh = () => setAttempt(value => value + 1);
    window.addEventListener(ADMIN_EXPERT_STATISTICS_REFRESH_EVENT, refresh);
    return () => window.removeEventListener(ADMIN_EXPERT_STATISTICS_REFRESH_EVENT, refresh);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getExpertStatistics()
      .then(result => {
        if (!active) return;
        setStatistics(result);
        setUpdatedAt(new Date());
      })
      .catch(reason => { if (active) setError(describeAdminExpertError(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  return <section aria-labelledby="expert-statistics-title" className="space-y-3">
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 id="expert-statistics-title" className="text-base font-semibold text-gray-900">전체 전문가 인증 통계</h2>
        <p className="text-xs text-gray-500">expert_profiles 전체 현재 상태 · 목록 검색 및 페이지 필터와 무관</p>
      </div>
      {updatedAt && <p className="text-xs text-gray-400">통계 조회 시각 {new Intl.DateTimeFormat("ko-KR", { dateStyle: "short", timeStyle: "short" }).format(updatedAt)}</p>}
    </div>

    {error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <span>{error}</span><Button variant="outline" size="sm" onClick={() => setAttempt(value => value + 1)}>통계 다시 조회</Button>
    </div> : loading || !statistics ? <div role="status" className="rounded-lg border bg-white p-6 text-sm text-gray-500">전체 통계를 불러오는 중…</div> : <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="전체 전문가" value={statistics.totalExperts} />
        {rows.map(row => <StatCard key={row.key} label={row.label} value={statistics[row.key]} />)}
      </div>
      <div className="rounded-lg border bg-white p-4 sm:p-5">
        <h3 className="mb-4 text-sm font-semibold text-gray-800">인증 상태별 분포</h3>
        {statistics.totalExperts === 0 ? <p className="py-5 text-center text-sm text-gray-500">집계할 전문가가 없습니다.</p> : <div role="img" aria-label="전체 전문가 인증 상태별 분포 차트" className="space-y-3">
          {rows.map(row => {
            const value = statistics[row.key];
            const share = statistics.totalExperts ? (value / statistics.totalExperts) * 100 : 0;
            return <div key={row.key} className="grid grid-cols-[5rem_minmax(0,1fr)_5rem] items-center gap-3 text-xs sm:grid-cols-[7rem_minmax(0,1fr)_8rem]">
              <span className="text-gray-600">{row.label}</span>
              <div className="h-3 overflow-hidden rounded-full bg-gray-100" aria-hidden="true"><div className={`h-full rounded-full ${row.bar}`} style={{ width: `${share}%` }} /></div>
              <span className="text-right font-medium tabular-nums text-gray-700">{value}명 · {share.toFixed(1)}%</span>
            </div>;
          })}
        </div>}
      </div>
    </>}
  </section>;
}

function StatCard({ label, value }: { label: string; value: number }) {
  return <div className="rounded-lg border bg-white px-4 py-3 sm:px-5 sm:py-4">
    <p className="text-xs text-gray-500">{label}</p>
    <strong className="mt-1 block text-2xl font-bold tabular-nums text-gray-900">{value.toLocaleString("ko-KR")}명</strong>
  </div>;
}
