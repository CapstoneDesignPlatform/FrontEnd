import { apiClient } from '../apiClient';
import { mapAdminPayment, mapAdminPaymentPage } from './paymentManagementModel';
export async function getAdminPayments(page: number, paidFrom: string, paidTo: string, status: string) {
  if (paidFrom && paidTo && paidFrom > paidTo) throw new Error('조회 시작일은 종료일보다 늦을 수 없습니다.');
  return mapAdminPaymentPage(await apiClient.get<unknown>('/admin/payments', { query: { page, size: 20, paidFrom: paidFrom || undefined, paidTo: paidTo || undefined, status: status || undefined } }));
}
export async function getAdminPayment(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('유효하지 않은 결제 ID입니다.');
  const value = await apiClient.get<{ payment: unknown }>('/admin/payments/' + id);
  const payment = mapAdminPayment(value?.payment);
  if (payment.payment_id !== id) throw new Error('요청한 결제와 응답이 일치하지 않습니다.');
  return payment;
}
export const adminPaymentStatus: Record<string, string> = {
  CREATED: '주문 생성', PROCESSING: '처리 중', WAITING_DEPOSIT: '입금 대기', PAID: '결제 완료',
  FAILED: '실패', CANCELED: '취소', UNKNOWN: '결과 확인 중',
};
