import { canOpenPayment, type PaymentContext, type PaymentCheckout, type ServicePayment, type PaymentAttempt } from '../../api/paymentModel';

export interface PaymentKeys { order: string; attempt: string }
export interface ServiceCheckoutPorts {
  context(code: string): Promise<PaymentContext>;
  create(code: string, bid: number, key: string): Promise<ServicePayment>;
  prepare(payment: number, key: string): Promise<PaymentAttempt>;
  checkout(payment: ServicePayment, attempt: number, pg: string): Promise<PaymentCheckout>;
  confirm(payment: number, attempt: number, reference: string): Promise<PaymentAttempt>;
  reconcile(payment: number, attempt: number): Promise<PaymentAttempt>;
  open(checkout: PaymentCheckout): Promise<{ paymentId?: string; code?: string; message?: string } | undefined>;
  assertSession(): void;
}

/** All mutations start with server recovery. Browser success never changes an announcement step. */
export async function payForService(code: string, bid: number, round: number, keys: PaymentKeys, ports: ServiceCheckoutPorts) {
  const check = () => ports.assertSession();
  check();
  let context = await ports.context(code);
  check();
  if (context.payment?.status === 'PAID') return context;
  if (context.selection_round !== round || !canOpenPayment(context)) throw new Error('결제 진행 상태가 변경되었습니다. 기존 결제 결과를 확인해 주세요.');
  let payment = context.payment;
  if (!payment) { payment = await ports.create(code, bid, keys.order); check(); }
  if (payment.bid_id !== bid || payment.selection_round !== round) throw new Error('선정된 전문가 정보가 변경되었습니다. 의뢰를 다시 조회해 주세요.');
  if (payment.status === 'CREATED') { await ports.prepare(payment.payment_id, keys.attempt); check(); }
  context = await ports.context(code);
  check();
  if (context.payment?.status === 'PAID') return context;
  if (!context.payment || context.payment.payment_id !== payment.payment_id || !context.attempt || !context.pg_payment_id
    || context.attempt.status !== 'PREPARED' || context.attempt.method !== 'CARD' || context.payment.status !== 'PROCESSING') {
    throw new Error('기존 결제 결과를 먼저 확인해 주세요.');
  }
  const checkout = await ports.checkout(context.payment, context.attempt.attempt_id, context.pg_payment_id);
  check();
  const result = await ports.open(checkout);
  check();
  if (!result) return context; // Mobile navigation or a closed window: keep the existing attempt.
  if (result.code !== undefined) throw new Error(result.message?.slice(0, 200) || '결제를 완료하지 않았습니다. 기존 결제 상태를 확인해 주세요.');
  if (result.paymentId !== context.pg_payment_id) throw new Error('결제창의 주문 정보가 일치하지 않습니다. 기존 결제 상태를 확인해 주세요.');
  return verifyServicePayment(code, ports, context.pg_payment_id);
}

/** Confirm only the PG identifier belonging to the current payer's server-side attempt. */
export async function verifyServicePayment(code: string, ports: ServiceCheckoutPorts, returnedId?: string | null) {
  ports.assertSession();
  const context = await ports.context(code);
  ports.assertSession();
  if (returnedId && returnedId !== context.pg_payment_id) throw new Error('현재 결제와 다른 결제창 응답입니다. 의뢰에서 다시 확인해 주세요.');
  if (context.payment?.status === 'PAID') return context;
  if (!context.payment || !context.attempt || !context.pg_payment_id) return context;
  if (['FAILED', 'CANCELED'].includes(context.payment.status)) return context;
  // A browser callback confirms once. Manual recovery must query the provider again,
  // even when an earlier confirmation returned READY and left the attempt prepared.
  if (returnedId && context.attempt.status === 'PREPARED') {
    await ports.confirm(context.payment.payment_id, context.attempt.attempt_id, context.pg_payment_id);
  } else {
    await ports.reconcile(context.payment.payment_id, context.attempt.attempt_id);
  }
  ports.assertSession();
  return ports.context(code);
}

const returnFields = ['paymentId', 'transactionType', 'txId', 'code', 'message', 'pgCode', 'pgMessage'];
export function readServiceReturn(search: string) {
  const p = new URLSearchParams(search);
  const paymentId = p.get('paymentId');
  const code = p.get('code');
  return { present: returnFields.some(key => p.has(key)), paymentId, failed: code !== null,
    message: code !== null ? (p.get('message') || '결제가 취소되었거나 완료되지 않았습니다.').slice(0, 200) : null };
}
export function stripServiceReturn(search: string) {
  const p = new URLSearchParams(search);
  returnFields.forEach(key => p.delete(key));
  return p.size ? `?${p}` : '';
}

export function paymentKeys(storage: Pick<Storage, 'getItem' | 'setItem'>, session: string, code: string, round: number): PaymentKeys {
  const name = `jindanmatch.servicePayment.v1:${session}:${code}:${round}`;
  const raw = storage.getItem(name);
  if (raw) {
    const v: unknown = JSON.parse(raw);
    if (v && typeof v === 'object' && 'order' in v && 'attempt' in v && typeof v.order === 'string' && typeof v.attempt === 'string'
      && /^[A-Za-z0-9._:-]{1,128}$/.test(v.order) && /^[A-Za-z0-9._:-]{1,128}$/.test(v.attempt)) return v as PaymentKeys;
    throw new Error('저장된 결제 정보를 확인하지 못했습니다. 기존 주문 상태를 먼저 확인해 주세요.');
  }
  const keys = { order: crypto.randomUUID(), attempt: crypto.randomUUID() };
  storage.setItem(name, JSON.stringify(keys)); // Persist before sending any write request.
  return keys;
}
