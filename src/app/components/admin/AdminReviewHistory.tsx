import { useEffect, useState } from "react";
import { getExpertReviewHistory, type AdminReviewEvent } from "../../../api/admin/expertApi";
import { describeAdminExpertError } from "../../../api/admin/adminReview";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";

const actions: Record<string, string> = {
  EXPERT_REVIEW_DOCUMENT_ACCESSED: "원본 서류 열람",
  EXPERT_VERIFICATION_STATUS_UPDATE: "인증 심사 상태 변경",
};

export function AdminReviewHistory({ userId, refresh }: { userId: number; refresh: number }) {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ content: AdminReviewEvent[]; totalPages: number } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError("");
    getExpertReviewHistory(userId, page, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(reason => { if (!controller.signal.aborted) setError(describeAdminExpertError(reason)); });
    return () => controller.abort();
  }, [userId, page, refresh, attempt]);

  return <Card>
    <CardHeader><CardTitle>심사 이력</CardTitle></CardHeader>
    <CardContent className="space-y-3 text-sm">
      {error ? <div role="alert"><p>{error}</p><Button size="sm" variant="outline" onClick={() => setAttempt(v => v + 1)}>다시 조회</Button></div>
        : !result ? <p role="status">심사 이력을 불러오는 중입니다.</p>
        : result.content.length === 0 ? <p>표시할 심사 이력이 없습니다.</p>
        : <ul className="divide-y divide-slate-100">{result.content.map(event => (
          <li key={event.id} className="flex flex-wrap gap-x-4 gap-y-1 py-2">
            <span>{actions[event.actionType] ?? "기타 심사 작업"}</span>
            <span>관리자 ID {event.adminId ?? "미기록"}</span>
            <span>{event.createdAt?.replace("T", " ") ?? "시각 미기록"}</span>
          </li>
        ))}</ul>}
      {result && result.totalPages > 1 && <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(v => v - 1)}>이전</Button>
        <span>{page + 1} / {result.totalPages}</span>
        <Button size="sm" variant="outline" disabled={page + 1 >= result.totalPages} onClick={() => setPage(v => v + 1)}>다음</Button>
      </div>}
    </CardContent>
  </Card>;
}
