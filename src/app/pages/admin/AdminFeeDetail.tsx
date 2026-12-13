import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { adminPaymentStatus, getAdminPayment } from '../../../api/admin/paymentManagement';
import { AdminInfoTable } from '../../components/admin/AdminInfoTable';
import { Button } from '../../components/ui/button';
import { useAsyncData } from '../../hooks/useAsyncData';
import { adminDate } from '../../utils/adminDisplay';
export function AdminFeeDetail() {
  const { memberNumber } = useParams();
  return <FeeScreen key={memberNumber} memberNumber={memberNumber} />;
}
function FeeScreen({ memberNumber }: { memberNumber?: string }) {
  const id = /^\d+$/.test(memberNumber || '') ? Number(memberNumber) : NaN;
  const load = useCallback(() => getAdminPayment(id), [id]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  const money = (value: number | null) => value == null ? '산정액 미등록' : `${value.toLocaleString('ko-KR')} ${data?.currency}`;
  return <div className="space-y-4"><Link to="/admin/fees/stats" className="text-sm text-blue-700 hover:underline">결제·수수료 내역으로</Link><h1 className="text-xl font-bold">결제·수수료 상세</h1>
    {isLoading && <p role="status">결제 정보를 불러오는 중입니다.</p>}
    {error && <div role="alert"><p>{error.message}</p><Button onClick={reload}>다시 조회</Button></div>}
    {data && !isLoading && !error && <>
      <AdminInfoTable title="결제 정보" rows={[
        ['결제 ID', data.payment_id], ['주문 ID', data.order_id], ['의뢰 코드', data.announcement_code],
        ['의뢰인', data.client?.name], ['전문가', data.expert?.name], ['소속', data.expert?.business_name],
        ['결제 금액', money(data.amount)], ['수수료 산정액', money(data.platform_fee_amount)], ['전문가 정산액', money(data.expert_settlement_amount)],
        ['결제 상태', adminPaymentStatus[data.payment_status] || data.payment_status], ['결제 수단', data.method],
        ['주문 생성일', adminDate(data.created_at)], ['결제일', data.paid_at ? adminDate(data.paid_at) : '결제일 미기록'],
      ]} />
      {data.settlement && <AdminInfoTable title="정산 잔액" rows={[
        ['총액', money(data.settlement.gross)], ['환불액', money(data.settlement.refunded)], ['지급 완료액', money(data.settlement.paid)],
        ['지급 예약액', money(data.settlement.reserved)], ['지급 가능액', money(data.settlement.available)],
      ]} />}
      {data.announcement_code && <Link className="inline-block text-sm text-blue-700 hover:underline" to={`/admin/projects/${encodeURIComponent(data.announcement_code)}`}>의뢰 상세 보기</Link>}
    </>}
  </div>;
}
