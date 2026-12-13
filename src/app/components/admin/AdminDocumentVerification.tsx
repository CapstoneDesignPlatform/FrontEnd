import { useEffect, useRef, useState } from "react";
import { getExpertDocumentVerification, isAiDocumentAnalysisCurrent, requestExpertDocumentAiAssist, type AdminAiDocumentAnalysis, type AdminDocumentVerification as Result } from "../../../api/admin/expertApi";
import { adminExpertRequestStatus } from "../../../api/admin/adminReview";
import type { AdminExpertDetail } from "../../../api/admin/expertApi";
import { Button } from "../ui/button";

const overallLabels: Record<Result["overallStatus"], string> = {
  REVIEW_REQUIRED: "확인할 불일치 후보가 있습니다",
  NO_DISCREPANCY_FOUND: "대조한 항목에서 차이를 찾지 못했습니다",
  INSUFFICIENT_EVIDENCE: "판정에 필요한 근거가 부족합니다",
};
const extractionLabels: Record<Result["fields"][number]["extractionStatus"], string> = {
  VALUE_FOUND: "값 후보 있음", NOT_FOUND: "찾지 못함", AMBIGUOUS: "여러 후보 또는 불명확", UNAVAILABLE: "OCR 결과 없음",
};
const comparisonLabels: Record<Result["fields"][number]["comparisonStatus"], string> = {
  MATCH: "일치", MISMATCH: "불일치 후보", MISSING: "추출값 없음", UNVERIFIABLE: "비교 불가",
};

export function AdminDocumentVerification({ detail, fileId, onConflict }: {
  detail: AdminExpertDetail;
  fileId: number;
  onConflict: () => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [aiResult, setAiResult] = useState<AdminAiDocumentAnalysis | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef(false);
  const aiInFlight = useRef(false);
  const conflictCallback = useRef(onConflict);
  conflictCallback.current = onConflict;
  const reviewUserId = detail.userId;
  const reviewVersion = detail.reviewVersion;
  const reviewDocumentsCurrent = detail.reviewDocumentsCurrent;

  useEffect(() => {
    if (attempt === 0) return;
    const controller = new AbortController();
    let active = true;
    inFlight.current = true;
    setLoading(true);
    setError("");
    getExpertDocumentVerification(detail, fileId, controller.signal)
      .then((value) => {
        if (!active) return;
        if (value.reviewVersion !== detail.reviewVersion || value.fileId !== fileId) {
          conflictCallback.current();
          return;
        }
        setResult(value);
      })
      .catch((reason: unknown) => {
        if (!active || controller.signal.aborted) return;
        if (adminExpertRequestStatus(reason) === 409) conflictCallback.current();
        else setError(adminExpertRequestStatus(reason) === 401 ? "관리자 로그인 세션을 확인해 주세요."
          : adminExpertRequestStatus(reason) === 403 ? "문서 분석 결과를 조회할 권한이 없습니다."
            : adminExpertRequestStatus(reason) === 404 ? "현재 제출본과 연결된 파일을 찾을 수 없습니다."
              : "문서 구조화 결과를 조회하지 못했습니다. 다시 시도해 주세요.");
      })
      .finally(() => { inFlight.current = false; if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [attempt, fileId, reviewUserId, reviewVersion, reviewDocumentsCurrent]);

  const run = () => {
    if (loading || inFlight.current) return;
    inFlight.current = true;
    setResult(null);
    setAiResult(null);
    setAttempt((value) => value + 1);
  };

  const runAiAssist = async () => {
    if (!result || aiLoading || aiInFlight.current || inFlight.current) return;
    aiInFlight.current = true;
    setAiLoading(true);
    setAiError("");
    try {
      const response = await requestExpertDocumentAiAssist(detail, fileId);
      if (!isAiDocumentAnalysisCurrent(response, detail, fileId, result.ocrRevision)) {
        setAiResult(null);
        setResult(null);
        conflictCallback.current();
        return;
      }
      setAiResult(response);
    } catch (reason: unknown) {
      if (adminExpertRequestStatus(reason) === 409) {
        setAiResult(null);
        setResult(null);
        conflictCallback.current();
      }
      else setAiError("AI 보조 분석을 완료하지 못했습니다. 설정 상태를 확인한 뒤 다시 시도해 주세요.");
    } finally {
      aiInFlight.current = false;
      setAiLoading(false);
    }
  };

  return <section className="mt-3 rounded-md border border-sky-200 bg-sky-50/60 p-3" aria-label="OCR 문서 정보 대조">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-semibold">OCR 정보 구조화·입력값 대조</h3>
        <p className="text-xs text-slate-600">현재 신청본의 OCR revision을 규칙 기반으로 읽습니다. 자동 승인·진위 판정은 하지 않습니다.</p>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={run} disabled={loading || detail.reviewDocumentsCurrent !== true}>
        {loading ? "분석 중…" : result ? "최신 OCR로 다시 분석" : "문서 정보 분석"}
      </Button>
    </div>
    {loading && <p role="status" className="mt-2 text-xs">현재 OCR revision을 확인하고 있습니다.</p>}
    {error && <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-red-700"><span>{error}</span><Button size="sm" variant="outline" onClick={run}>다시 시도</Button></div>}
    {result && <div className="mt-3 space-y-3" aria-live="polite">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span className="font-medium">{overallLabels[result.overallStatus]}</span>
        <span>OCR {result.ocrStatus} · revision {result.ocrRevision}</span>
        <span>신청본 version {result.reviewVersion}</span>
        <time dateTime={result.analyzedAt}>분석 시각 {result.analyzedAt}</time>
      </div>
      {result && <div className="rounded border border-violet-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h4 className="text-sm font-semibold">선택적 AI 보조 추출</h4><p className="text-xs text-slate-600">규칙 분석에서 찾지 못했거나 후보가 모호한 항목만 명시적으로 요청합니다. AI 결과는 심사 판단을 변경하지 않습니다.</p></div>
          <Button type="button" size="sm" variant="outline" onClick={runAiAssist} disabled={aiLoading || loading || detail.reviewDocumentsCurrent !== true}>{aiLoading ? "AI 분석 중…" : aiResult?.status === "FAILED" ? "AI 보조 분석 다시 시도" : "AI 보조 분석 요청"}</Button>
        </div>
        {aiError && <p role="alert" className="mt-2 text-xs text-red-700">{aiError}</p>}
        {aiResult && <div className="mt-2 space-y-2 text-xs" aria-live="polite">
          <p role="status">AI 상태: {({ NOT_CONFIGURED: "미설정 · 규칙 결과만 사용", NOT_NEEDED: "추가 추출 불필요", INPUT_TOO_LARGE: "분석 입력 한도 초과 · 규칙 결과 유지", COMPLETED: "보조 분석 완료", FAILED: "분석 실패 · 규칙 결과 유지" } as const)[aiResult.status]} · OCR revision {aiResult.ocrRevision}</p>
          {aiResult.fields.length === 0 ? <p>표시할 AI 후보가 없습니다.</p> : <ul className="list-disc space-y-1 pl-5">{aiResult.fields.map((field, index) => <li key={`${field.field}:${index}`}><strong>{field.field}</strong>: {field.value ?? "근거 검증 실패"} · 근거 {field.evidenceStatus} · 비교 {field.comparisonStatus}{field.evidence && <blockquote className="mt-1 border-l-2 pl-2 text-slate-600">{field.evidence}</blockquote>}</li>)}</ul>}
          <p className="text-slate-600">AI 출력은 OCR 원문에 포함된 근거와 서버 검증을 통과한 경우에만 후보로 표시됩니다. 승인 또는 반려는 별도 관리자 동작입니다.</p>
        </div>}
      </div>}
      <div className="overflow-x-auto rounded border bg-white">
        <table className="w-full min-w-[680px] text-xs">
          <thead><tr className="bg-slate-100 text-left"><th className="p-2">항목</th><th className="p-2">추출 후보</th><th className="p-2">등록 정보</th><th className="p-2">비교</th><th className="p-2">추출 상태</th></tr></thead>
          <tbody>{result.fields.map((field) => <tr key={field.field} className="border-t align-top">
            <th scope="row" className="p-2 text-left font-medium">{field.label}</th>
            <td className="p-2 break-words">{field.extractedValue ?? "추출값 없음"}{field.candidates.length > 1 && <ul className="mt-1 list-disc pl-4">{field.candidates.map((candidate, index) => <li key={`${candidate.lineNumber}:${index}`}>{candidate.value ?? "읽을 수 없는 후보"} · {candidate.reason ?? `문서 ${candidate.lineNumber}행`}</li>)}</ul>}{field.candidates.length > 0 && <p className="mt-1 text-slate-500">근거: {field.candidates.map(candidate => `문서 ${candidate.lineNumber}행`).join(", ")}</p>}</td>
            <td className="p-2 break-words">{field.submittedValue || "미등록"}</td>
            <td className="p-2">{comparisonLabels[field.comparisonStatus]}</td>
            <td className="p-2">{extractionLabels[field.extractionStatus]}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs text-slate-600">결과는 심사 참고용입니다. 원본 문서와 제출 정보를 확인해 최종 판단해 주세요.</p>
    </div>}
  </section>;
}
