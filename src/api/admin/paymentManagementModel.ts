export interface AdminPayment {
  payment_id: number; order_id: string | null; announcement_code: string | null;
  client: { user_id: number | null; name: string | null; business_name: string | null } | null;
  expert: { user_id: number | null; name: string | null; business_name: string | null } | null;
  amount: number; currency: string; method: string; payment_status: string; paid_at: string | null; created_at: string | null;
  platform_fee_amount: number | null; expert_settlement_amount: number | null; fee_policy_version: string | null;
  settlement: { gross: number | null; refunded: number | null; paid: number | null; reserved: number | null; available: number | null } | null;
}
function record(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function amount(value: unknown): number | null {
  if (value == null) return null;
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '' || (typeof value === 'string' && !value.trim())) throw new Error('결제 금액을 확인할 수 없습니다.');
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error('결제 금액을 확인할 수 없습니다.');
  return n;
}
export function mapAdminPayment(value: unknown): AdminPayment {
  if (!record(value) || !Number.isSafeInteger(value.payment_id) || Number(value.payment_id) <= 0
    || typeof value.currency !== 'string' || !value.currency.trim() || typeof value.payment_status !== 'string') throw new Error('결제 정보를 확인할 수 없습니다.');
  const total = amount(value.amount);
  if (total === null) throw new Error('결제 금액을 확인할 수 없습니다.');
  const party = (v: unknown) => {
    if (v == null) return null;
    if (!record(v)) throw new Error('결제 당사자 정보를 확인할 수 없습니다.');
    return { user_id: Number.isSafeInteger(v.user_id) ? Number(v.user_id) : null, name: typeof v.name === 'string' ? v.name : null, business_name: typeof v.business_name === 'string' ? v.business_name : null };
  };
  const text = (key: string) => typeof value[key] === 'string' ? value[key] as string : null;
  if (value.settlement != null && !record(value.settlement)) throw new Error('정산 정보를 확인할 수 없습니다.');
  const settlement = record(value.settlement) ? value.settlement : null;
  return {
    payment_id: Number(value.payment_id), amount: total, currency: value.currency, method: text('method') || '확인 필요', payment_status: value.payment_status,
    order_id: text('order_id'), announcement_code: text('announcement_code'), paid_at: text('paid_at'), created_at: text('created_at'),
    fee_policy_version: text('fee_policy_version'), client: party(value.client), expert: party(value.expert),
    platform_fee_amount: amount(value.platform_fee_amount), expert_settlement_amount: amount(value.expert_settlement_amount),
    settlement: settlement ? { gross: amount(settlement.gross), refunded: amount(settlement.refunded), paid: amount(settlement.paid), reserved: amount(settlement.reserved), available: amount(settlement.available) } : null,
  };
}
export function mapAdminPaymentPage(value: unknown) {
  if (!record(value) || !Array.isArray(value.content) || !Number.isSafeInteger(value.totalElements) || Number(value.totalElements) < 0
    || !Number.isSafeInteger(value.totalPages) || Number(value.totalPages) < 0) throw new Error('결제 목록을 확인할 수 없습니다.');
  return { content: value.content.map(mapAdminPayment), total: Number(value.totalElements), totalPages: Number(value.totalPages) };
}
