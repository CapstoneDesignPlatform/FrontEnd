import { ApiClient, apiClient } from './apiClient';
import { mapAttempt, mapCheckout, mapPayment, mapPaymentContext, type ServicePayment } from './paymentModel';

async function timed<T>(request: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try { return await request(controller.signal); }
  finally { window.clearTimeout(timer); }
}
function paymentApi(client: ApiClient, prefix = '', headers: Record<string, string> = {}) {
  return {
    async context(code: string) {
      return mapPaymentContext(await timed(signal => client.get<unknown>(`${prefix}/announcements/${encodeURIComponent(code)}/payment-context`, { signal, headers })), code);
    },
    async create(code: string, bid: number, key: string) {
      const p = mapPayment(await timed(signal => client.post<unknown>(`${prefix}/announcements/${encodeURIComponent(code)}/payments`, {
        signal, headers: { ...headers, 'Idempotency-Key': key }, body: { bid_id: bid, method: 'CARD' },
      })));
      if (p.announcement_code !== code || p.bid_id !== bid) throw new Error('결제 주문이 현재 의뢰와 일치하지 않습니다.');
      return p;
    },
    async prepare(payment: number, key: string) {
      const result = mapAttempt(await timed(signal => client.post<unknown>(`${prefix}/payments/${payment}/attempts`, {
        signal, headers: { ...headers, 'Idempotency-Key': key }, body: { method: 'CARD' },
      })));
      if (result.payment_id !== payment) throw new Error('결제 시도 정보가 일치하지 않습니다.');
      return result;
    },
    async checkout(payment: ServicePayment, attempt: number, pgId: string) {
      return mapCheckout(await timed(signal => client.get<unknown>(`${prefix}/payments/${payment.payment_id}/attempts/${attempt}/checkout`, { signal, headers })), payment, pgId);
    },
    async confirm(payment: number, attempt: number, reference: string) {
      return mapAttempt(await timed(signal => client.post<unknown>(`${prefix}/payments/${payment}/attempts/${attempt}/confirmations`, {
        signal, headers, body: { confirmation_reference: reference },
      })));
    },
    async reconcile(payment: number, attempt: number) {
      return mapAttempt(await timed(signal => client.post<unknown>(`${prefix}/payments/${payment}/attempts/${attempt}/reconciliations`, { signal, headers })));
    },
  };
}
export const servicePayments = paymentApi(apiClient);
const guestClient = new ApiClient({ getAccessToken: () => undefined });
export function guestServicePayments(phoneToken: string) {
  return paymentApi(guestClient, '/guest', { 'X-Phone-Token': phoneToken });
}
