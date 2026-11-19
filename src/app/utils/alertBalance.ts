export interface AlertUsage {
  remainingCount: number;
  usedCount: number;
  /** 이미 차감 처리한 의뢰 번호. 같은 의뢰가 다시 성공 처리돼도 한 번만 차감한다. */
  deliveredJobPostIds: number[];
  /** 관리자가 알림 서비스를 정지했는지. 정지 중에는 알림을 보내지 않는다. */
  suspended: boolean;
  /** 무제한 등급인지. 무제한이면 잔여 횟수를 보지 않고 차감하지도 않는다. */
  unlimited: boolean;
}

/** deducted: 1회 차감하고 발송, delivered: 무제한 등급이라 차감 없이 발송. */
export type AlertDeliveryOutcome = "deducted" | "delivered" | "failed" | "duplicate" | "no-balance" | "suspended";

export interface AlertDelivery {
  jobPostId: number;
  success: boolean;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/**
 * 브라우저에 저장된 값을 사용량으로 해석한다. 잔여 횟수를 읽을 수 없으면 null을 돌려준다.
 * 사용 횟수와 처리된 의뢰 목록이 없던 이전 저장 값은 기본 사용 횟수와 빈 목록으로 읽는다.
 */
export function parseAlertUsage(saved: unknown, defaultUsedCount: number): AlertUsage | null {
  if (typeof saved !== "object" || saved === null) return null;

  const { remainingCount, usedCount, deliveredJobPostIds, suspended, unlimited } = saved as Record<string, unknown>;
  if (!isCount(remainingCount)) return null;

  return {
    remainingCount,
    usedCount: isCount(usedCount) ? usedCount : defaultUsedCount,
    deliveredJobPostIds: Array.isArray(deliveredJobPostIds)
      ? [...new Set(deliveredJobPostIds.filter((id): id is number => Number.isSafeInteger(id)))]
      : [],
    suspended: suspended === true,
    unlimited: unlimited === true,
  };
}

/**
 * 새 의뢰 알림 1건의 발송 결과를 이용권 사용량에 반영한다.
 * 발송에 성공한 의뢰만, 의뢰당 한 번만 1회를 차감한다. 입력값은 바꾸지 않는다.
 * 서비스가 정지된 회원에게는 알림을 보내지 않으므로 발송 결과와 상관없이 그대로 둔다.
 * 무제한 등급은 잔여 횟수를 줄이지 않고 받은 횟수만 센다.
 */
export function applyAlertDelivery(
  usage: AlertUsage,
  delivery: AlertDelivery,
): { usage: AlertUsage; outcome: AlertDeliveryOutcome } {
  if (usage.suspended) return { usage, outcome: "suspended" };
  if (!delivery.success) return { usage, outcome: "failed" };
  if (usage.deliveredJobPostIds.includes(delivery.jobPostId)) return { usage, outcome: "duplicate" };
  if (!usage.unlimited && usage.remainingCount < 1) return { usage, outcome: "no-balance" };

  return {
    usage: {
      ...usage,
      remainingCount: usage.unlimited ? usage.remainingCount : usage.remainingCount - 1,
      usedCount: usage.usedCount + 1,
      deliveredJobPostIds: [...usage.deliveredJobPostIds, delivery.jobPostId],
    },
    outcome: usage.unlimited ? "delivered" : "deducted",
  };
}

/**
 * 이용권 결제가 확인됐을 때 등급에 정해진 횟수를 지급한다. 횟수형 이용권은 남은 횟수에 더하고,
 * 무제한 이용권은 무제한으로 바꾼다. 무제한에서 횟수형으로 바꾸면 지급 횟수부터 다시 센다.
 */
export function applyPlanPurchase(usage: AlertUsage, alertLimit: number | "unlimited"): AlertUsage {
  if (alertLimit === "unlimited") return { ...usage, unlimited: true };

  return {
    ...usage,
    unlimited: false,
    remainingCount: (usage.unlimited ? 0 : usage.remainingCount) + alertLimit,
  };
}
