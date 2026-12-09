import type { AnnouncementDetail } from './clientAnnouncementsModel';

export type PaymentStatus = 'CREATED' | 'PROCESSING' | 'WAITING_DEPOSIT' | 'PAID' | 'FAILED' | 'CANCELED' | 'UNKNOWN';
export type AttemptStatus = 'PREPARED' | 'REQUESTED' | 'WAITING_DEPOSIT' | 'SUCCEEDED' | 'FAILED' | 'CANCELED' | 'UNKNOWN';
export interface ServicePayment {
  payment_id: number; order_id: string; announcement_code: string; bid_id: number;
  selection_round: number; amount: number; currency: 'KRW'; status: PaymentStatus;
}
export interface PaymentAttempt {
  attempt_id: number; payment_id: number; status: AttemptStatus; payment_status: PaymentStatus; method: 'CARD' | 'TRANSFER' | 'VIRTUAL_ACCOUNT';
}
export interface SettlementSummary {
  simulated?: boolean;
  state: 'PAYMENT_REQUIRED' | 'AWAITING_RECEIPT' | 'PENDING_REVIEW' | 'PENDING_EXTERNAL_PROVIDER' | 'PROCESSING' | 'PAID' | 'ON_HOLD';
  gross: number | null; platform_amount: number | null; expert_amount: number | null;
  paid: number | null; reserved: number | null; available: number | null; policy_version: string | null;
}
export interface PaymentContext {
  announcement_code: string; selection_round: number; progress_step: number;
  payment: ServicePayment | null; attempt: PaymentAttempt | null; pg_payment_id: string | null; settlement: SettlementSummary;
}
export interface PaymentCheckout {
  store_id: string; channel_key: string; payment_id: string; order_name: string;
  total_amount: number; currency: 'KRW'; pay_method: 'CARD'; environment: 'SANDBOX';
}

const paymentStates = ['CREATED', 'PROCESSING', 'WAITING_DEPOSIT', 'PAID', 'FAILED', 'CANCELED', 'UNKNOWN'];
const attemptStates = ['PREPARED', 'REQUESTED', 'WAITING_DEPOSIT', 'SUCCEEDED', 'FAILED', 'CANCELED', 'UNKNOWN'];
const settlementStates = ['PAYMENT_REQUIRED', 'AWAITING_RECEIPT', 'PENDING_REVIEW', 'PENDING_EXTERNAL_PROVIDER', 'PROCESSING', 'PAID', 'ON_HOLD'];
export const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const positiveId = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const money = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 9999999999999;
function invalid(): never { throw new Error('결제 응답을 확인할 수 없습니다. 다시 조회해 주세요.'); }

export function mapPayment(v: unknown): ServicePayment {
  if (!record(v) || !positiveId(v.payment_id) || !positiveId(v.bid_id) || !positiveId(v.selection_round)
    || !text(v.order_id) || !text(v.announcement_code) || !positiveId(v.amount) || v.amount > 9999999999999
    || v.currency !== 'KRW' || !paymentStates.includes(String(v.status))) return invalid();
  return v as unknown as ServicePayment;
}
export function mapAttempt(v: unknown): PaymentAttempt {
  if (!record(v) || !positiveId(v.attempt_id) || !positiveId(v.payment_id)
    || !attemptStates.includes(String(v.status)) || !paymentStates.includes(String(v.payment_status))
    || !['CARD', 'TRANSFER', 'VIRTUAL_ACCOUNT'].includes(String(v.method))) return invalid();
  return v as unknown as PaymentAttempt;
}
export function mapPaymentContext(v: unknown, code: string): PaymentContext {
  if (!record(v) || v.announcement_code !== code || typeof v.selection_round !== 'number' || !Number.isSafeInteger(v.selection_round) || v.selection_round < 0
    || !positiveId(v.progress_step) || v.progress_step > 7 || !record(v.settlement) || !settlementStates.includes(String(v.settlement.state))) return invalid();
  for (const key of ['gross', 'platform_amount', 'expert_amount', 'paid', 'reserved', 'available']) {
    if (v.settlement[key] !== null && !money(v.settlement[key])) return invalid();
  }
  if (v.settlement.simulated !== undefined && typeof v.settlement.simulated !== 'boolean') return invalid();
  if (v.settlement.policy_version !== null && !text(v.settlement.policy_version)) return invalid();
  const payment = v.payment === null ? null : mapPayment(v.payment);
  const attempt = v.attempt === null ? null : mapAttempt(v.attempt);
  if (payment && (payment.announcement_code !== code || payment.selection_round !== v.selection_round)) return invalid();
  if (attempt && (!payment || attempt.payment_id !== payment.payment_id || attempt.payment_status !== payment.status)) return invalid();
  if (v.pg_payment_id !== null && (typeof v.pg_payment_id !== 'string' || !/^[A-Za-z0-9._:-]{1,100}$/.test(v.pg_payment_id))) return invalid();
  if (v.pg_payment_id && !attempt) return invalid();
  return { ...v, payment, attempt } as unknown as PaymentContext;
}
export function mapCheckout(v: unknown, payment: ServicePayment, pgId: string): PaymentCheckout {
  if (!record(v) || !text(v.store_id) || !text(v.channel_key) || !text(v.order_name)
    || v.payment_id !== pgId || v.total_amount !== payment.amount || v.currency !== payment.currency
    || v.pay_method !== 'CARD' || v.environment !== 'SANDBOX') return invalid();
  return v as unknown as PaymentCheckout;
}

export function selectedPaymentBid(project: Pick<AnnouncementDetail, 'status' | 'progress_step' | 'bids' | 'selection_round'>) {
  const bids = project.bids.filter(b => b.status === 'SELECTED' || b.result === 'SELECTED');
  const bid = bids.length === 1 ? bids[0] : null;
  return project.status === 'CLOSED' && project.progress_step === 3 && positiveId(project.selection_round)
    && bid && positiveId(bid.bid_id) && positiveId(bid.final_amount) ? bid : null;
}
export function canOpenPayment(context: PaymentContext) {
  return context.progress_step === 3 && (!context.payment || context.payment.status === 'CREATED'
    || (context.payment.status === 'PROCESSING' && context.attempt?.status === 'PREPARED' && context.attempt.method === 'CARD'));
}

export const settlementLabels: Record<SettlementSummary['state'], string> = {
  PAYMENT_REQUIRED: '결제 대기', AWAITING_RECEIPT: '결과물 수령 대기', PENDING_REVIEW: '정산 검토 대기',
  PENDING_EXTERNAL_PROVIDER: '지급 보류', PROCESSING: '지급 처리 중', PAID: '지급 완료', ON_HOLD: '정산 보류',
};
export const paymentLabels: Record<PaymentStatus, string> = {
  CREATED: '결제 대기', PROCESSING: '결제 진행 중', WAITING_DEPOSIT: '입금 대기', PAID: '결제 완료',
  FAILED: '결제 실패', CANCELED: '결제 취소', UNKNOWN: '결제 결과 확인 중',
};
