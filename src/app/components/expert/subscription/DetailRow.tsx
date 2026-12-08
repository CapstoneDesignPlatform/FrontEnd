import type { ReactNode } from "react";

import { cn } from "../../ui/utils";

/** 구독 정보 한 줄(이름 - 값). dl 안에서 쓴다. strong은 맨 아래 합계 줄에 쓴다. */
export function DetailRow({ label, strong = false, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong && "border-t border-slate-200 pt-2")}>
      <dt className={strong ? "font-semibold text-slate-950" : "text-slate-600"}>{label}</dt>
      <dd className={cn("text-right tabular-nums text-slate-950", strong ? "text-lg font-semibold" : "font-medium")}>
        {children}
      </dd>
    </div>
  );
}
