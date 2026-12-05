import { useState } from "react";
import { mockExpertJobsDto, mockExpertMembership } from "../../../mocks/expert";
import { recordMockAlertDelivery, resetMockExpertAlertBalance } from "../../../mocks/expertAlertBalance";
import type { AlertDeliveryOutcome } from "../../utils/alertBalance";
import { Button } from "../ui/button";

const jobs = mockExpertJobsDto.items;

const outcomeMessages: Record<AlertDeliveryOutcome, { text: string; className: string }> = {
  deducted: { text: "알림 발송 성공으로 1회를 차감했습니다.", className: "text-blue-700" },
  delivered: { text: "무제한 등급이라 차감 없이 발송했습니다.", className: "text-blue-700" },
  failed: { text: "알림 발송 실패로 횟수를 유지했습니다.", className: "text-red-700" },
  duplicate: { text: "이미 알림을 보낸 의뢰라서 다시 처리하지 않았습니다.", className: "text-gray-700" },
  "no-balance": { text: "잔여 횟수가 없어 차감하지 않았습니다.", className: "text-red-700" },
  suspended: { text: "서비스가 정지된 회원이라 알림을 보내지 않았습니다.", className: "text-red-700" },
};
const storageError = {
  text: "이 브라우저에 변경사항을 저장할 수 없습니다. 브라우저 저장 공간을 확인해 주세요.",
  className: "text-red-700",
};

/** 예시 모드에서 새 의뢰 알림의 발송 결과를 직접 만들어 이용권 차감을 확인한다. */
export function MockAlertDeliveryPanel({ deliveredJobPostIds }: { deliveredJobPostIds: number[] }) {
  const [jobPostId, setJobPostId] = useState(jobs[0]?.id);
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState<{ text: string; className: string } | null>(null);

  const job = jobs.find((item) => item.id === jobPostId);

  const send = async (success: boolean) => {
    if (!job || isSending) return;
    setIsSending(true);
    try {
      const message = outcomeMessages[await recordMockAlertDelivery(job.id, success)];
      setResult({ ...message, text: `${job.announcement_code} · ${message.text}` });
    } catch {
      setResult(storageError);
    } finally {
      setIsSending(false);
    }
  };

  const reset = async () => {
    if (isSending) return;
    setIsSending(true);
    try {
      await resetMockExpertAlertBalance();
      setResult({ text: "예시 회원의 등급, 횟수, 발송 기록, 정지 상태를 처음 상태로 되돌렸습니다.", className: "text-gray-700" });
    } catch {
      setResult(storageError);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section
      aria-labelledby="mock-alert-delivery-title"
      className="space-y-2 rounded border border-gray-300 bg-white px-4 py-3"
    >
      <div className="flex items-center gap-2">
        <h2 id="mock-alert-delivery-title" className="text-sm font-semibold">예시 알림 발송</h2>
        <span className="rounded border border-gray-300 px-1.5 py-0.5 text-xs text-gray-600">예시 모드 전용</span>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto h-7 px-2 text-xs text-gray-600"
          disabled={isSending}
          onClick={reset}
        >
          처음 상태로 되돌리기
        </Button>
      </div>
      <p className="text-xs text-gray-500">
        새 의뢰 알림을 예시 회원 {mockExpertMembership.memberNumber}에게 보낸 것으로 처리합니다. 실제 카카오톡은
        발송되지 않습니다. 발송에 성공한 의뢰만 의뢰당 한 번 1회를 차감하고, 무제한 등급은 차감하지 않습니다.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="알림을 보낼 의뢰"
          className="h-8 min-w-0 max-w-full rounded-md border bg-white px-2 text-xs"
          value={jobPostId}
          disabled={isSending}
          onChange={(e) => setJobPostId(Number(e.target.value))}
        >
          {jobs.map((item) => (
            <option key={item.id} value={item.id}>
              {item.announcement_code} · {item.title}
              {deliveredJobPostIds.includes(item.id) ? " (발송 완료)" : ""}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          className="bg-[#009689] px-4 text-xs hover:bg-[#007d71]"
          disabled={!job || isSending}
          onClick={() => send(true)}
        >
          발송 성공 처리
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="px-4 text-xs"
          disabled={!job || isSending}
          onClick={() => send(false)}
        >
          발송 실패 처리
        </Button>
      </div>
      <p aria-live="polite" className={`min-h-4 text-xs font-medium ${result?.className ?? ""}`}>
        {result?.text}
      </p>
    </section>
  );
}
