/** 결제 1건으로 시작된 구독. 시각은 모두 밀리초 타임스탬프다. */
export interface SubscriptionReceipt {
  orderId: string;
  amount: number;
  paidAt: number;
  periodStart: number;
  /** 이용 기간이 끝나는 시각이자 다음 결제 예정 시각. */
  periodEnd: number;
}

/**
 * 달력 기준으로 개월 수를 더한다. 같은 날짜가 없는 달은 그 달의 마지막 날로 맞춘다.
 * (1월 31일 + 1개월 = 2월 28일 또는 29일)
 */
export function addMonths(timestamp: number, months: number): number {
  const date = new Date(timestamp);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return date.getTime();
}

export function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

export function formatWon(amount: number): string {
  return `${amount.toLocaleString("ko-KR")}원`;
}

/** 저장된 값을 구독 영수증으로 해석한다. 형식이 맞지 않으면 null을 돌려준다. */
export function parseSubscriptionReceipt(saved: unknown): SubscriptionReceipt | null {
  if (typeof saved !== "object" || saved === null) return null;

  const { orderId, amount, paidAt, periodStart, periodEnd } = saved as Record<string, unknown>;
  const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  if (typeof orderId !== "string" || !orderId) return null;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) return null;
  if (!isTime(paidAt) || !isTime(periodStart) || !isTime(periodEnd) || periodEnd <= periodStart) return null;
  return { orderId, amount, paidAt, periodStart, periodEnd };
}
