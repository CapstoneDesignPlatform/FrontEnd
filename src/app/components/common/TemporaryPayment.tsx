import { toast } from "sonner";
import { useRef, useState } from "react";
import { ApiError } from "../../../api/apiClient";
import { canStartDiagnosis, startGuestDiagnosis, startMemberDiagnosis } from "../../../api/diagnosisStart";
import type { AnnouncementDetail } from "../../../api/clientAnnouncementsModel";
import { clearGuestSession, readGuestSession } from "../../../api/guestLookup";
import { Button } from "../ui/button";

export function TemporaryPayment({ project, viewer, reload, disabled = false, onBusyChange }: {
  project: AnnouncementDetail; viewer: "member" | "guest"; reload: () => void;
  disabled?: boolean; onBusyChange?: (busy: boolean) => void;
}) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (project.status !== "CLOSED" || project.progress_step !== 3) return null;
  const eligible = canStartDiagnosis(project);
  async function pay() {
    if (lock.current || disabled || !eligible) return;
    lock.current = true; setBusy(true); onBusyChange?.(true); setError("");
    try {
      if (viewer === "guest") {
        const session = readGuestSession();
        if (!session) { clearGuestSession(); reload(); return; }
        await startGuestDiagnosis(project.announcement_code, session.phoneToken);
      } else {
        await startMemberDiagnosis(project.announcement_code);
      }
      toast.success("진단 시작 단계로 이동했습니다.");
      reload();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401 && viewer === "guest") { clearGuestSession(); reload(); }
      if (cause instanceof ApiError && cause.status === 409) reload();
      const message = cause instanceof ApiError && cause.status === 404
        ? "단계 전환을 사용할 수 없습니다. 공고 코드와 서버의 local/test 프로필을 확인해 주세요."
        : cause instanceof Error ? cause.message : "단계를 변경하지 못했습니다.";
      setError(message);
      toast.error(message);
    } finally {
      lock.current = false; setBusy(false); onBusyChange?.(false);
    }
  }
  return <section aria-label="진단 시작" className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-center gap-3"><Button type="button" disabled={disabled || busy || !eligible} onClick={() => void pay()}>{busy ? "처리 중..." : "결제"}</Button>
      <p className="text-sm font-medium text-red-600">아직 결제기능 준비중입니다.</p></div>
    <p className="text-sm text-slate-600">현재 버튼은 실제 결제 없이 진단 시작 단계로 이동합니다.</p>
    {!eligible && <p className="text-sm text-slate-500">전문가 1명을 선정한 후 진행할 수 있습니다.</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
  </section>;
}
