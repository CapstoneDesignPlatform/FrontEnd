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
  "회원번호",
  "업체명",
  "대표자",
  "연락처",
  "사업자등록번호",
  "이메일",
  "등급",
  "이용 가능 횟수",
  "사용 횟수",
  "알림 상태",
  "상세",
];

const cell = "border-b border-r border-gray-200 px-2 py-1";

/**
 * 관리자 "알림서비스 사용관리"의 실제 서버 화면. 전문가 목록에서 회원등급을 보여준다.
 * 이용 가능 횟수·사용 횟수와 추가·차감·정지는 서버에 기능이 아직 없어 "준비 중"으로 둔다.
 */
export function ExpertMembershipList() {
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
  // 등급 정보가 추가되기 전 버전의 서버는 등급을 보내지 않는다.
  const gradeMissing = phase === "ready" && rows.length > 0 && rows.every((row) => row.grade === null);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold">알림서비스 사용관리</h1>
        <p className="mt-0.5 text-xs text-gray-500">전문가별 회원등급과 새 의뢰 알림 이용 현황을 확인합니다.</p>
      </div>

      <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        지금은 전문가별 회원등급만 확인할 수 있습니다. 이용 가능 횟수·사용 횟수 조회와 횟수 추가·차감, 알림 정지는
        서버 기능이 준비되면 이 화면에서 쓸 수 있습니다.
      </p>
      {gradeMissing && (
        <p role="status" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          서버가 회원등급을 보내지 않고 있습니다. 서버가 최신 버전인지 확인해 주세요.
        </p>
      )}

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
                    <td className={`${cell} font-mono`}>{row.memberNumber}</td>
                    <td className={`${cell} whitespace-nowrap`}>{row.businessName || "-"}</td>
                    <td className={`${cell} whitespace-nowrap`}>{row.representativeName || row.name || "-"}</td>
                    <td className={`${cell} whitespace-nowrap`}>{row.phone || "-"}</td>
                    <td className={`${cell} font-mono`}>{row.businessNumber || "-"}</td>
                    <td className={cell}>{row.email || "-"}</td>
                    <td className={cell}>
                      {row.grade ? (
                        <span className={`rounded px-1.5 py-0.5 ${gradeClassName[row.grade]}`}>
                          {membershipGradeNames[row.grade]}
                        </span>
                      ) : (
                        <span className="text-gray-500">확인 불가</span>
                      )}
                      {!row.approved && <span className="ml-1 whitespace-nowrap text-gray-500">(미인증)</span>}
                    </td>
                    <td className={`${cell} text-center text-gray-400`}>준비 중</td>
                    <td className={`${cell} text-center text-gray-400`}>준비 중</td>
                    <td className={`${cell} text-center text-gray-400`}>준비 중</td>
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
