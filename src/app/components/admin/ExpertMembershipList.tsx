import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";

import { EXPERT_MEMBERSHIP_PAGE_SIZE, getExpertMemberships } from "../../../api/admin/expertMembershipApi";
import { membershipGradeNames, type MembershipGrade } from "../../../api/subscriptionMappers";
import type { ExpertMembershipPage } from "../../utils/adminExpertMembership";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

const gradeClassName: Record<MembershipGrade, string> = {
  premium: "bg-yellow-100 text-yellow-700",
  special: "bg-blue-100 text-blue-700",
  business: "bg-gray-100 text-gray-600",
};

const columns = [
  "번호",
  "사용자 ID",
  "업체명",
  "대표자",
  "연락처",
  "사업자등록번호",
  "이메일",
  "등급",
  "상세",
];

const cell = "border-b border-r border-gray-200 px-2 py-1";

/** 실제 전문가 목록에서 제공하는 회원 정보와 등급만 표시한다. */
export function ExpertMembershipList({ title = "알림서비스 사용관리" }: { title?: string } = {}) {
  const [page, setPage] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [data, setData] = useState<ExpertMembershipPage | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let ignore = false;
    setPhase("loading");
    getExpertMemberships(page, keyword).then(
      (result) => {
        if (ignore) return;
        setData(result);
        setPhase("ready");
      },
      () => {
        if (ignore) return;
        setPhase("error");
      },
    );
    return () => {
      ignore = true;
    };
  }, [page, keyword, round]);

  const search = (event: FormEvent) => {
    event.preventDefault();
    setPage(0);
    setKeyword(keywordInput.trim());
  };

  const rows = data?.rows ?? [];
  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="mt-0.5 text-xs text-gray-500">전문가별 회원 정보와 회원등급을 확인합니다.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <form onSubmit={search} className="flex items-center gap-2">
          <Input
            aria-label="전문가 검색"
            placeholder="이름·이메일·연락처·전문 분야"
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            className="h-8 w-64 text-xs"
          />
          <Button type="submit" size="sm" variant="outline" className="gap-1 text-xs">
            <Search className="h-3 w-3" aria-hidden="true" />
            검색
          </Button>
        </form>
        <p className="text-xs text-gray-600">
          {data ? `전체 ${data.totalCount.toLocaleString("ko-KR")}명` : ""}
        </p>
      </div>

      <div className="overflow-hidden rounded border border-gray-300">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-gray-100">
                {columns.map((name) => (
                  <th
                    key={name}
                    className="whitespace-nowrap border-b border-r border-gray-300 px-2 py-1.5 text-left font-semibold text-gray-700 last:border-r-0"
                  >
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {phase === "error" ? (
                <tr>
                  <td colSpan={columns.length} className="px-2 py-8 text-center">
                    <p role="alert" className="text-red-700">전문가 목록을 불러오지 못했습니다.</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="mt-2 text-xs"
                      onClick={() => setRound((value) => value + 1)}
                    >
                      다시 시도
                    </Button>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-2 py-8 text-center text-gray-600">
                    {phase === "loading"
                      ? "전문가 목록을 불러오는 중입니다."
                      : keyword
                        ? "검색 조건에 맞는 전문가가 없습니다."
                        : "등록된 전문가가 없습니다."}
                  </td>
                </tr>
              ) : (
                rows.map((row, index) => (
                  <tr
                    key={row.userId}
                    className={`transition-colors hover:bg-blue-50 ${index % 2 === 1 ? "bg-gray-50" : "bg-white"} ${phase === "loading" ? "opacity-60" : ""}`}
                  >
                    <td className={`${cell} text-center`}>{(data?.page ?? 0) * EXPERT_MEMBERSHIP_PAGE_SIZE + index + 1}</td>
                    <td className={`${cell} font-mono`}>{row.userId}</td>
                    <td className={`${cell} whitespace-nowrap`}>{row.businessName || "미등록"}</td>
                    <td className={`${cell} whitespace-nowrap`}>{row.representativeName || "미등록"}</td>
                    <td className={`${cell} whitespace-nowrap`}>{row.phone || "미등록"}</td>
                    <td className={`${cell} font-mono`}>{row.businessNumber || "미등록"}</td>
                    <td className={cell}>{row.email || "미등록"}</td>
                    <td className={cell}>
                      {row.grade ? (
                        <span className={`rounded px-1.5 py-0.5 ${gradeClassName[row.grade]}`}>
                          {membershipGradeNames[row.grade]}
                        </span>
                      ) : (
                        <span className="text-gray-500">미등록</span>
                      )}
                      {!row.approved && <span className="ml-1 whitespace-nowrap text-gray-500">(미인증)</span>}
                    </td>
                    <td className="border-b border-gray-200 px-2 py-1">
                      <Link to={`/admin/experts/detail/${row.userId}`} className="whitespace-nowrap text-blue-600 hover:underline">
                        회원 정보 →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-xs"
            disabled={phase === "loading" || data.page <= 0}
            onClick={() => setPage(data.page - 1)}
          >
            이전
          </Button>
          <span className="tabular-nums text-gray-700">
            {data.page + 1} / {data.totalPages}쪽
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-xs"
            disabled={phase === "loading" || data.page >= data.totalPages - 1}
            onClick={() => setPage(data.page + 1)}
          >
            다음
          </Button>
        </div>
      )}
    </div>
  );
}
