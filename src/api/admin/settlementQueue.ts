import { ApiError, apiClient } from '../apiClient';
import { positiveId, record } from '../paymentModel';

export type QueueStatus = 'PENDING' | 'COMPLETED';
export interface QueueRow {
  payment_id: number; announcement_code: string; title: string; company_name: string | null;
  client_name: string; expert_name: string; gross: number; platform_amount: number;
  expert_amount: number; paid: number; reserved: number; remaining: number;
  state: 'PENDING' | 'PROCESSING' | 'PARTIALLY_PAID' | 'ON_HOLD' | 'COMPLETED'; simulated?: boolean;
}
export interface QueuePage { items: QueueRow[]; total: number; page: number; size: number }
export interface PayoutAccount {
  id: number; account_revision: number; bank: string; holder: string;
  masked_number: string; state: string; kyc_verified: boolean;
}
export interface FinancialResult {
  id: number; type: string; state: string; submit_claimed?: boolean;
  payment_id?: number; amount?: number; account_revision?: number; balance_version?: number;
  execution_state?: string; created_at?: string; failure_code?: string; provider_environment?: string;
  bank?: string; holder?: string; masked_number?: string; simulated?: boolean;
}
export interface QueueDetail {
  request: QueueRow; balance_version: number; available: number; account: PayoutAccount | null;
  simulation_available?: boolean; simulation_blockers?: string[]; simulation_supported?: boolean;
  simulation_amount?: number; simulation_platform_amount?: number;
  provider_available: boolean; blockers: string[]; approvals: FinancialResult[]; operations: FinancialResult[];
}
const nonnegative = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
export function mapQueueRow(v: unknown): QueueRow {
  if (!record(v) || !positiveId(v.payment_id)
    || !['announcement_code', 'title', 'client_name', 'expert_name'].every(k => typeof v[k] === 'string' && v[k].trim())
    || !(v.company_name === null || typeof v.company_name === 'string')
    || !['gross', 'platform_amount', 'expert_amount', 'paid', 'reserved', 'remaining'].every(k => nonnegative(v[k]))
    || (v.simulated !== undefined && typeof v.simulated !== 'boolean')
    || !['PENDING', 'PROCESSING', 'PARTIALLY_PAID', 'ON_HOLD', 'COMPLETED'].includes(String(v.state))) throw new Error('정산 의뢰 정보를 확인할 수 없습니다.');
  return v as unknown as QueueRow;
}
export function mapFinancialResult(v: unknown): FinancialResult {
  if (!record(v) || !positiveId(v.id) || typeof v.type !== 'string' || typeof v.state !== 'string') throw new Error('지급 응답을 확인할 수 없습니다. 새로고침해 주세요.');
  return v as unknown as FinancialResult;
}
export function mapQueueDetail(v: unknown): QueueDetail {
  if (!record(v) || !Number.isSafeInteger(v.balance_version) || Number(v.balance_version) < 0 || !nonnegative(v.available)
    || typeof v.provider_available !== 'boolean' || !Array.isArray(v.blockers) || !v.blockers.every(x => typeof x === 'string')
    || !Array.isArray(v.approvals) || !Array.isArray(v.operations)
    || (v.simulation_supported !== undefined && typeof v.simulation_supported !== 'boolean')
    || (v.simulation_amount !== undefined && !nonnegative(v.simulation_amount))
    || (v.simulation_platform_amount !== undefined && !nonnegative(v.simulation_platform_amount))
    || (v.simulation_available !== undefined && typeof v.simulation_available !== 'boolean')
    || (v.simulation_blockers !== undefined && (!Array.isArray(v.simulation_blockers) || !v.simulation_blockers.every(x => typeof x === 'string')))) throw new Error('지급 상세 정보를 확인할 수 없습니다.');
  const a = v.account;
  if (a !== null && (!record(a) || !positiveId(a.id) || !positiveId(a.account_revision)
    || typeof a.bank !== 'string' || typeof a.holder !== 'string' || typeof a.masked_number !== 'string'
    || !/^\*{4}\d{4}$/.test(a.masked_number) || !['UNVERIFIED', 'VERIFIED', 'UNKNOWN', 'REJECTED'].includes(String(a.state))
    || typeof a.kyc_verified !== 'boolean' || 'number' in a || 'encrypted_details' in a)) throw new Error('정산 계좌 정보를 확인할 수 없습니다.');
  return { ...v, request: mapQueueRow(v.request), approvals: v.approvals.map(mapFinancialResult), operations: v.operations.map(mapFinancialResult) } as unknown as QueueDetail;
}
async function timed<T>(request: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try { return await request(controller.signal); } finally { clearTimeout(timer); }
}
export async function getSettlementQueue(status: QueueStatus, page: number): Promise<QueuePage> {
  const v = await timed(signal => apiClient.get<unknown>('/admin/settlement-queue', { signal, query: { status, page, size: 20 } }));
  if (!record(v) || !Array.isArray(v.items) || !Number.isSafeInteger(v.total) || Number(v.total) < 0 || v.page !== page || v.size !== 20) throw new Error('정산 목록을 확인할 수 없습니다.');
  return { items: v.items.map(mapQueueRow), total: Number(v.total), page, size: 20 };
}
export async function getSettlementQueueDetail(payment: number) {
  if (!positiveId(payment)) throw new Error('올바른 결제번호가 아닙니다.');
  const result = mapQueueDetail(await timed(signal => apiClient.get<unknown>(`/admin/settlement-queue/${payment}`, { signal })));
  if (result.request.payment_id !== payment) throw new Error('현재 의뢰와 정산 정보가 일치하지 않습니다.');
  return result;
}
export function canPay(detail: QueueDetail) {
  return detail.request.state !== 'COMPLETED' && detail.provider_available && detail.blockers.length === 0
    && detail.account?.state === 'VERIFIED' && detail.account.kyc_verified && Number.isSafeInteger(detail.available) && detail.available > 0;
}
export async function requestPayout(confirmed: QueueDetail, assertSession: () => void) {
  assertSession();
  const payment = confirmed.request.payment_id;
  const fresh = await getSettlementQueueDetail(payment);
  assertSession();
  if (!canPay(fresh) || fresh.balance_version !== confirmed.balance_version || fresh.account?.id !== confirmed.account?.id
    || fresh.account?.account_revision !== confirmed.account?.account_revision || fresh.available !== confirmed.available) throw new Error('계좌 또는 정산 상태가 변경되었습니다. 새로고침 후 다시 확인해 주세요.');
  const latest = fresh.approvals[0];
  const reusable = latest?.state === 'APPROVED' && latest.balance_version === fresh.balance_version
    && latest.account_revision === fresh.account!.account_revision && latest.amount === fresh.available
    && fresh.operations[0]?.state !== 'FAILED';
  const approval = reusable ? latest : mapFinancialResult(await timed(signal => apiClient.post<unknown>(`/admin/payments/${payment}/payout-approvals`, {
    signal, body: { decision: 'APPROVED', expected_balance_version: fresh.balance_version,
      account_id: fresh.account!.id, expected_account_revision: fresh.account!.account_revision,
      amount: fresh.available, reason_code: 'ADMIN_SETTLEMENT_PAYMENT' },
  })));
  assertSession();
  const operation = mapFinancialResult(await timed(signal => apiClient.post<unknown>(`/admin/payments/${payment}/payouts`, {
    signal, headers: { 'Idempotency-Key': `admin-payout-${payment}-${approval.id}` }, body: { approval_id: approval.id },
  })));
  assertSession();
  if (operation.type !== 'PAYOUT') return operation;
  if (operation.state === 'READY' && !operation.submit_claimed) return executePayout(operation.id, assertSession);
  return operation;
}
export function simulationAmount(detail: QueueDetail) { return detail.simulation_amount ?? detail.available; }
export function canSimulate(detail: QueueDetail) {
  return detail.simulation_available === true && detail.request.state !== 'COMPLETED' && !!detail.account
    && Number.isSafeInteger(simulationAmount(detail)) && simulationAmount(detail) > 0;
}
export async function simulatePayout(confirmed: QueueDetail, assertSession: () => void) {
  assertSession();
  const payment = confirmed.request.payment_id;
  const fresh = await getSettlementQueueDetail(payment);
  assertSession();
  if (!canSimulate(fresh) || fresh.balance_version !== confirmed.balance_version || fresh.account?.id !== confirmed.account?.id
    || fresh.account?.account_revision !== confirmed.account?.account_revision || fresh.available !== confirmed.available
    || simulationAmount(fresh) !== simulationAmount(confirmed)) throw new Error('계좌 또는 정산 상태가 변경되었습니다. 새로고침 후 다시 확인해 주세요.');
  const result = mapFinancialResult(await timed(signal => apiClient.post<unknown>(`/admin/settlement-queue/${payment}/simulations`, {
    signal, body: { expected_balance_version: fresh.balance_version, account_id: fresh.account!.id,
      expected_account_revision: fresh.account!.account_revision, amount: simulationAmount(fresh) },
  })));
  assertSession();
  if (result.type !== 'SIMULATED_PAYOUT' || result.simulated !== true || result.state !== 'SUCCEEDED') throw new Error('모의 정산 결과를 확인할 수 없습니다. 최신 상태를 조회해 주세요.');
  return result;
}
export async function executePayout(id: number, assertSession: () => void) {
  assertSession();
  return mapFinancialResult(await timed(signal => apiClient.post<unknown>(`/admin/financial-operations/${id}/execute`, { signal })));
}
export async function reconcilePayout(id: number, assertSession: () => void) {
  assertSession();
  return mapFinancialResult(await timed(signal => apiClient.post<unknown>(`/admin/financial-operations/${id}/reconciliations`, { signal })));
}
export function payoutError(cause: unknown) {
  if (cause instanceof ApiError && cause.status === 409) return '계좌·정산 정보가 변경됐거나 지급 조건을 충족하지 않습니다. 최신 상태를 조회해 주세요.';
  if (cause instanceof ApiError && cause.status === 503) return '지급 서비스를 사용할 수 없습니다. 최신 상태를 조회해 주세요.';
  if (cause instanceof DOMException && cause.name === 'AbortError') return '응답이 지연되었습니다. 처리됐을 수 있으니 최신 지급 상태를 조회해 주세요.';
  return cause instanceof Error ? cause.message : '정산 처리에 실패했습니다. 최신 상태를 조회해 주세요.';
}
export const queueLabels: Record<QueueRow['state'], string> = {
  PENDING: '정산 대기', PROCESSING: '지급 처리 중', PARTIALLY_PAID: '일부 지급', ON_HOLD: '정산 보류', COMPLETED: '종료',
};
