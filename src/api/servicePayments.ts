import { apiClient } from './apiClient';
import { mapAttempt, mapCheckout, mapPayment, mapPaymentContext, type ServicePayment } from './paymentModel';

async function timed<T>(request: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try { return await request(controller.signal); }
  finally { window.clearTimeout(timer); }
}

export const servicePayments = {
  async context(code: string) {
    return mapPaymentContext(await timed(signal => apiClient.get<unknown>(`/announcements/${encodeURIComponent(code)}/payment-context`, { signal })), code);
  },
  async create(code: string, bid: number, key: string) {
    const p = mapPayment(await timed(signal => apiClient.post<unknown>(`/announcements/${encodeURIComponent(code)}/payments`, {
      signal, headers: { 'Idempotency-Key': key }, body: { bid_id: bid, method: 'CARD' },
    })));
    if (p.announcement_code !== code || p.bid_id !== bid) throw new Error('결제 주문이 현재 의뢰와 일치하지 않습니다.');
    return p;
  },
  async prepare(payment: number, key: string) {
    const result = mapAttempt(await timed(signal => apiClient.post<unknown>(`/payments/${payment}/attempts`, {
      signal, headers: { 'Idempotency-Key': key }, body: { method: 'CARD' },
    })));
    if (result.payment_id !== payment) throw new Error('결제 시도 정보가 일치하지 않습니다.');
    return result;
  },
  async checkout(payment: ServicePayment, attempt: number, pgId: string) {
    return mapCheckout(await timed(signal => apiClient.get<unknown>(`/payments/${payment.payment_id}/attempts/${attempt}/checkout`, { signal })), payment, pgId);
  },
  async confirm(payment: number, attempt: number, reference: string) {
    return mapAttempt(await timed(signal => apiClient.post<unknown>(`/payments/${payment}/attempts/${attempt}/confirmations`, {
      signal, body: { confirmation_reference: reference },
    })));
  },
  async reconcile(payment: number, attempt: number) {
    return mapAttempt(await timed(signal => apiClient.post<unknown>(`/payments/${payment}/attempts/${attempt}/reconciliations`, { signal })));
  },
};
