import { useSyncExternalStore } from "react";
import { shouldUseMockApi } from "../api/apiMode";
import {
  applyAlertDelivery,
  parseAlertUsage,
  type AlertDeliveryOutcome,
  type AlertUsage,
} from "../app/utils/alertBalance";
import { mockExpertMembership } from "./expert";

const storageKey = `jindanmatch.mock.alertBalance.v1.${mockExpertMembership.memberNumber}`;

interface AlertBalance extends AlertUsage {
  lastAdjustment?: { delta: number; reason: string };
}

const initialBalance: AlertBalance = {
  remainingCount: mockExpertMembership.initialRemainingAlerts,
  usedCount: mockExpertMembership.initialUsedAlerts,
  deliveredJobPostIds: [],
};

function readBalance(raw: string | null): AlertBalance {
  if (!raw) return initialBalance;
  try {
    const saved = JSON.parse(raw);
    const usage = parseAlertUsage(saved, initialBalance.usedCount);
    if (!usage) return initialBalance;
    const adjustment = saved.lastAdjustment;
    return {
      ...usage,
      lastAdjustment: Number.isSafeInteger(adjustment?.delta) && typeof adjustment.reason === "string"
        ? { delta: adjustment.delta, reason: adjustment.reason }
        : undefined,
    };
  } catch {
    return initialBalance;
  }
}

function writeBalance(balance: AlertBalance) {
  window.localStorage.setItem(storageKey, JSON.stringify(balance));
  window.dispatchEvent(new Event(storageKey));
}

/** 읽고 쓰는 사이에 다른 탭이 끼어들지 않도록 같은 잠금 안에서 실행한다. */
async function withBalanceLock<T>(task: () => T): Promise<T> {
  return navigator.locks ? navigator.locks.request(storageKey, task) : task();
}

function getSnapshot() {
  if (!shouldUseMockApi) return null;
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function subscribe(notify: () => void) {
  if (!shouldUseMockApi) return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) notify();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(storageKey, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(storageKey, notify);
  };
}

export function useMockExpertAlertBalance() {
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);
  return shouldUseMockApi ? readBalance(raw) : null;
}

/** 관리자가 잔여 횟수를 직접 조정한다. 사용 횟수와 처리된 의뢰 기록은 그대로 둔다. */
export async function saveMockExpertAlertBalance(before: number, after: number, reason: string) {
  return withBalanceLock(() => {
    const current = readBalance(window.localStorage.getItem(storageKey));
    if (current.remainingCount !== before) return false;

    writeBalance({
      ...current,
      remainingCount: after,
      lastAdjustment: { delta: after - before, reason },
    });
    return true;
  });
}

/** 새 의뢰 알림 1건의 발송 결과를 기록한다. 실제로 차감됐을 때만 저장한다. */
export async function recordMockAlertDelivery(jobPostId: number, success: boolean): Promise<AlertDeliveryOutcome> {
  return withBalanceLock(() => {
    const current = readBalance(window.localStorage.getItem(storageKey));
    const { usage, outcome } = applyAlertDelivery(current, { jobPostId, success });
    if (outcome === "deducted") {
      writeBalance({ ...usage, lastAdjustment: current.lastAdjustment });
    }
    return outcome;
  });
}
