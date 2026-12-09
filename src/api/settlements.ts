import { apiClient } from './apiClient';
import { positiveId, record } from './paymentModel';

export interface SettlementBalance {
  payment_id: number; gross: number; refunded: number; platform_amount: number; expert_amount: number;
  reserved: number; paid: number; recoverable: number; estimated_available: number;
  version: number; calculation_state: string; payout_executable: boolean;
  announcement_code?: string; simulated?: boolean;
}
export function mapSettlementBalances(v: unknown): SettlementBalance[] {
  if (!Array.isArray(v)) throw new Error('정산 목록의 형식을 확인할 수 없습니다.');
  return v.map(row => {
    if (!record(row) || !positiveId(row.payment_id) || typeof row.version !== 'number' || !Number.isSafeInteger(row.version) || row.version < 0
      || (row.announcement_code !== undefined && (typeof row.announcement_code !== 'string' || !row.announcement_code.trim()))
      || (row.simulated !== undefined && typeof row.simulated !== 'boolean')
      || !['ESTIMATED', 'POLICY_HOLD'].includes(String(row.calculation_state)) || typeof row.payout_executable !== 'boolean'
      || !['gross', 'refunded', 'platform_amount', 'expert_amount', 'reserved', 'paid', 'recoverable', 'estimated_available']
        .every(k => typeof row[k] === 'number' && Number.isFinite(row[k]) && row[k] >= 0)) throw new Error('정산 금액이나 상태를 확인할 수 없습니다.');
    return row as unknown as SettlementBalance;
  });
}
export async function getSettlements(viewer: 'expert' | 'admin', page: number) {
  return mapSettlementBalances(await apiClient.get<unknown>(viewer === 'expert' ? '/expert/me/settlements' : '/admin/settlements', { query: { page, size: 20 } }));
}
export async function getExpertSettlement(payment: number) {
  const row = mapSettlementBalances([await apiClient.get<unknown>(`/expert/me/settlements/${payment}`)])[0];
  if (row.payment_id !== payment) throw new Error('현재 의뢰와 정산 내역이 일치하지 않습니다.');
  return row;
}
export function settlementBalanceLabel(row: SettlementBalance) {
  if (row.calculation_state === 'POLICY_HOLD' || row.recoverable > 0) return '정산 보류';
  if (row.paid >= row.expert_amount && row.expert_amount > 0 && row.reserved === 0) return row.simulated ? '모의 정산 완료' : '지급 완료';
  if (row.reserved > 0) return '지급 처리 중';
  if (row.paid > 0) return '일부 지급';
  return '지급 보류';
}
