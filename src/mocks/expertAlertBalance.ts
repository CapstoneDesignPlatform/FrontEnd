import { useSyncExternalStore } from "react";
import { shouldUseMockApi } from "../api/apiMode";
import {
  applyAlertDelivery,
  applyPlanPurchase,
  parseAlertUsage,
  type AlertDeliveryOutcome,
  type AlertUsage,
} from "../app/utils/alertBalance";
import { addMonths, parseSubscriptionReceipt, type SubscriptionReceipt } from "../app/utils/subscription";
import { mockExpertMembership, mockExpertPlans } from "./expert";

// v2: 등급을 비즈니스·스페셜·프리미엄으로 바꾸면서 이전 저장 값(v1)과 섞이지 않게 키를 올렸다.
const storageKey = `jindanmatch.mock.alertBalance.v2.${mockExpertMembership.memberNumber}`;

export type ExpertPlanGrade = keyof typeof mockExpertPlans;

interface AlertBalance extends AlertUsage {
  grade: ExpertPlanGrade;
  /** 구독료를 내는 등급일 때만 있다. */
  subscription?: SubscriptionReceipt;
  /** 구독 중일 때 다음 결제를 자동으로 하는지. 끄면 낸 기간까지만 이용한다. */
  autoRenew: boolean;
  lastAdjustment?: { delta: number; reason: string };
}

const isUnlimited = (grade: ExpertPlanGrade) => typeof mockExpertPlans[grade].alertLimit !== "number";

const initialBalance: AlertBalance = {
  grade: mockExpertMembership.grade,
  remainingCount: mockExpertMembership.initialRemainingAlerts,
  usedCount: mockExpertMembership.initialUsedAlerts,
  deliveredJobPostIds: [],
  suspended: false,
  unlimited: isUnlimited(mockExpertMembership.grade),
  autoRenew: false,
};

function readBalance(raw: string | null): AlertBalance {
  if (!raw) return initialBalance;
  try {
    const saved = JSON.parse(raw);
    const usage = parseAlertUsage(saved, initialBalance.usedCount);
    if (!usage) return initialBalance;
    const grade: ExpertPlanGrade = Object.keys(mockExpertPlans).includes(saved.grade)
      ? saved.grade
      : initialBalance.grade;
    const adjustment = saved.lastAdjustment;
    const subscription = parseSubscriptionReceipt(saved.subscription) ?? undefined;
    return {
      ...usage,
      grade,
      // 무제한 여부는 등급에서 정해지므로 저장된 값보다 등급을 따른다.
      unlimited: isUnlimited(grade),
      subscription,
      // 자동 결제 설정이 생기기 전에 저장된 구독은 켜진 것으로 읽는다.
      autoRenew: Boolean(subscription) && saved.autoRenew !== false,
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

interface AdminChange {
  adjustment?: { before: number; after: number; reason: string };
  suspended?: boolean;
}

/**
 * 관리자가 잔여 횟수를 조정하거나 알림 서비스를 정지·재개한다. 사용 횟수와 처리된 의뢰 기록은 그대로 둔다.
 * 조정하려는 사이 다른 화면에서 잔여 횟수가 바뀌었으면 아무것도 저장하지 않고 false를 돌려준다.
 */
export async function saveMockExpertAlertBalance({ adjustment, suspended }: AdminChange) {
  return withBalanceLock(() => {
    const current = readBalance(window.localStorage.getItem(storageKey));
    if (adjustment && current.remainingCount !== adjustment.before) return false;

    writeBalance({
      ...current,
      ...(adjustment && {
        remainingCount: adjustment.after,
        lastAdjustment: { delta: adjustment.after - adjustment.before, reason: adjustment.reason },
      }),
      ...(suspended !== undefined && { suspended }),
    });
    return true;
  });
}

export type MockSubscriptionPayment =
  | { ok: true; receipt: SubscriptionReceipt }
  | { ok: false; reason: "declined" | "already-subscribed" | "not-payable" };

/**
 * 구독료 결제를 흉내 낸다. 실제 결제는 하지 않고, 카드 승인 여부는 화면에서 고른 값을 그대로 쓴다.
 * 승인되면 등급을 바꾸고 이용 기간을 시작하며 등급에 정해진 알림 횟수를 지급한다.
 * 백엔드와 같이 비즈니스 등급일 때만 새로 구독할 수 있다. 연동 후에는 모두 서버가 처리할 일이다.
 */
export async function payMockSubscription(grade: ExpertPlanGrade, approved: boolean): Promise<MockSubscriptionPayment> {
  return withBalanceLock(() => {
    const current = readBalance(window.localStorage.getItem(storageKey));
    const plan = mockExpertPlans[grade];
    if (plan.price <= 0) return { ok: false, reason: "not-payable" };
    if (current.grade !== "business") return { ok: false, reason: "already-subscribed" };
    if (!approved) return { ok: false, reason: "declined" };

    const paidAt = Date.now();
    const random = window.crypto.getRandomValues(new Uint32Array(1))[0];
    const receipt: SubscriptionReceipt = {
      orderId: `SUB-${paidAt.toString(36)}-${random.toString(36)}`.toUpperCase(),
      amount: plan.price,
      paidAt,
      periodStart: paidAt,
      periodEnd: addMonths(paidAt, plan.periodMonths),
    };
    const granted = typeof plan.alertLimit === "number" ? plan.alertLimit : "unlimited";

    writeBalance({
      ...current,
      ...applyPlanPurchase(current, granted),
      grade,
      subscription: receipt,
      // 결제 화면에서 정기결제에 동의하고 결제했으므로 자동 결제가 켜진 상태로 시작한다.
      autoRenew: true,
      // 무제한이 되면 이전 횟수 조정 내역은 더 이상 잔여 횟수를 설명하지 못하므로 지운다.
      lastAdjustment: granted === "unlimited"
        ? undefined
        : { delta: granted, reason: `${plan.grade} 구독 결제` },
    });
    return { ok: true, receipt };
  });
}

/**
 * 구독의 자동 결제를 켜거나 끈다. 끄더라도 등급과 이용 기간은 그대로다.
 * 구독 중이 아니면 아무것도 바꾸지 않고 false를 돌려준다.
 */
export async function setMockAutoRenew(enabled: boolean) {
  return withBalanceLock(() => {
    const current = readBalance(window.localStorage.getItem(storageKey));
    if (current.grade === "business" || !current.subscription) return false;
    writeBalance({ ...current, autoRenew: enabled });
    return true;
  });
}

/** 예시 회원의 등급, 횟수, 발송 기록, 정지 상태를 처음 상태로 되돌린다. */
export async function resetMockExpertAlertBalance() {
  return withBalanceLock(() => {
    window.localStorage.removeItem(storageKey);
    window.dispatchEvent(new Event(storageKey));
  });
}

/** 새 의뢰 알림 1건의 발송 결과를 기록한다. 알림이 실제로 나갔을 때만 저장한다. */
export async function recordMockAlertDelivery(jobPostId: number, success: boolean): Promise<AlertDeliveryOutcome> {
  return withBalanceLock(() => {
    const current = readBalance(window.localStorage.getItem(storageKey));
    const { usage, outcome } = applyAlertDelivery(current, { jobPostId, success });
    if (outcome === "deducted" || outcome === "delivered") {
      writeBalance({ ...current, ...usage });
    }
    return outcome;
  });
}
