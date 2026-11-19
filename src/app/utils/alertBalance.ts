export interface AlertUsage {
  remainingCount: number;
  usedCount: number;
  /** 이미 차감 처리한 의뢰 번호. 같은 의뢰가 다시 성공 처리돼도 한 번만 차감한다. */
  deliveredJobPostIds: number[];
}

export type AlertDeliveryOutcome = "deducted" | "failed" | "duplicate" | "no-balance";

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

  const { remainingCount, usedCount, deliveredJobPostIds } = saved as Record<string, unknown>;
  if (!isCount(remainingCount)) return null;

  return {
    remainingCount,
    usedCount: isCount(usedCount) ? usedCount : defaultUsedCount,
    deliveredJobPostIds: Array.isArray(deliveredJobPostIds)
      ? [...new Set(deliveredJobPostIds.filter((id): id is number => Number.isSafeInteger(id)))]
      : [],
  };
}

/**
 * 새 의뢰 알림 1건의 발송 결과를 이용권 사용량에 반영한다.
 * 발송에 성공한 의뢰만, 의뢰당 한 번만 1회를 차감한다. 입력값은 바꾸지 않는다.
 */
export function applyAlertDelivery(
  usage: AlertUsage,
  delivery: AlertDelivery,
): { usage: AlertUsage; outcome: AlertDeliveryOutcome } {
  if (!delivery.success) return { usage, outcome: "failed" };
  if (usage.deliveredJobPostIds.includes(delivery.jobPostId)) return { usage, outcome: "duplicate" };
  if (usage.remainingCount < 1) return { usage, outcome: "no-balance" };

  return {
    usage: {
      remainingCount: usage.remainingCount - 1,
      usedCount: usage.usedCount + 1,
      deliveredJobPostIds: [...usage.deliveredJobPostIds, delivery.jobPostId],
    },
    outcome: "deducted",
  };
}
