import { useId, useState } from "react";

import { formatDate } from "../../../utils/subscription";
import { Badge } from "../../ui/badge";
import { Button } from "../../ui/button";

interface AutoRenewControlProps {
  /** 지금 자동 결제가 켜져 있는지. */
  enabled: boolean;
  /** 이용 기간이 끝나는 시각(밀리초). 모르면 날짜 없이 안내한다. */
  periodEnd: number | null;
  /** 다시 켤 때 동의를 받는 문구. */
  consentText: string;
  /** 자동 결제를 켜거나 끈다. 실패하면 화면에 보여줄 안내를 담은 Error를 던진다. */
  onChange: (enabled: boolean) => Promise<void>;
}

type Mode = "idle" | "turning-off" | "turning-on";

/**
 * 구독의 자동 결제를 끄거나 다시 켠다.
 * 끄면 이미 낸 기간까지는 그대로 이용하고 다음 결제만 멈춘다. 다시 켤 때는 정기결제 동의를 새로 받는다.
 */
export function AutoRenewControl({ enabled, periodEnd, consentText, onChange }: AutoRenewControlProps) {
  const titleId = useId();
  const [mode, setMode] = useState<Mode>("idle");
  const [agreed, setAgreed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const endDate = periodEnd === null ? null : formatDate(periodEnd);

  const reset = () => {
    setMode("idle");
    setAgreed(false);
    setError("");
  };

  const submit = async (next: boolean) => {
    if (isBusy) return;
    if (next && !agreed) {
      setError("정기결제에 동의해 주세요.");
      return;
    }
    setIsBusy(true);
    setError("");
    setNotice("");
    try {
      await onChange(next);
      reset();
      setNotice(next ? "자동 결제를 켰습니다." : "자동 결제를 해제했습니다.");
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : "자동 결제 설정을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section aria-labelledby={titleId} className="space-y-3 rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={titleId} className="text-sm font-semibold text-slate-950">자동 결제</h3>
        <Badge
          variant="outline"
          className={enabled ? "border-blue-200 bg-blue-50 text-blue-700" : "border-slate-300 bg-slate-50 text-slate-700"}
        >
          {enabled ? "켜짐" : "꺼짐"}
        </Badge>
      </div>

      <p className="text-sm text-slate-700">
        {enabled
          ? endDate
            ? `이용 기간이 끝나는 ${endDate}에 등록한 카드로 자동 결제됩니다.`
            : "이용 기간이 끝나는 날 등록한 카드로 자동 결제됩니다."
          : endDate
            ? `자동 결제가 꺼져 있습니다. ${endDate}까지 이용할 수 있고, 그 뒤에는 결제되지 않습니다.`
            : "자동 결제가 꺼져 있습니다. 이용 기간이 끝난 뒤에는 결제되지 않습니다."}
      </p>

      {mode === "idle" && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setNotice("");
            setError("");
            setMode(enabled ? "turning-off" : "turning-on");
          }}
        >
          {enabled ? "자동 결제 해제" : "자동 결제 다시 켜기"}
        </Button>
      )}

      {mode === "turning-off" && (
        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm text-amber-900">
            {endDate
              ? `해제하면 ${endDate}까지는 지금 등급을 그대로 이용하고, 그 뒤에는 결제되지 않습니다.`
              : "해제하면 이용 기간이 끝날 때까지는 지금 등급을 그대로 이용하고, 그 뒤에는 결제되지 않습니다."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={isBusy} onClick={() => submit(false)}>
              {isBusy ? "해제하는 중…" : "해제하기"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={isBusy} onClick={reset}>
              취소
            </Button>
          </div>
        </div>
      )}

      {mode === "turning-on" && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={agreed}
              disabled={isBusy}
              onChange={(event) => {
                setAgreed(event.target.checked);
                setError("");
              }}
              className="mt-1 accent-blue-700"
            />
            <span>{consentText}</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={isBusy} onClick={() => submit(true)}>
              {isBusy ? "설정하는 중…" : "동의하고 켜기"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={isBusy} onClick={reset}>
              취소
            </Button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <p aria-live="polite" className={notice ? "text-sm text-blue-700" : "sr-only"}>{notice}</p>
    </section>
  );
}
