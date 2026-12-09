import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { guestServicePayments, servicePayments } from '../../../api/servicePayments';
import { readGuestSession } from '../../../api/guestLookup';
import { paymentLabels, settlementLabels } from '../../../api/paymentModel';
import { formatAmount } from '../../../api/clientAnnouncementsModel';
import { useAsyncData } from '../../hooks/useAsyncData';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { ExpertSettlementPanel } from '../expert/ExpertSettlementPanel';

export function ServiceSettlementCard({ code, step, viewer }: { code: string; step: number; viewer: 'member' | 'expert' | 'guest' }) {
  if (step < 4) return null;
  return <SettlementContent key={`${code}:${step}`} code={code} viewer={viewer} />;
}
function SettlementContent({ code, viewer }: { code: string; viewer: 'member' | 'expert' | 'guest' }) {
  const load = useCallback(() => {
    if (viewer !== 'guest') return servicePayments.context(code);
    const session = readGuestSession();
    if (!session) throw new Error('휴대폰 인증을 다시 진행해 주세요.');
    return guestServicePayments(session.phoneToken).context(code);
  }, [code, viewer]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  const settlement = data?.settlement;
  if (viewer === 'expert' && data && data.progress_step === 6) {
    return <ExpertSettlementPanel context={data} refresh={reload} refreshing={isLoading} />;
  }
  return <Card><CardHeader><CardTitle>결제 및 전문가 정산</CardTitle></CardHeader><CardContent className="space-y-4">
    {isLoading && <p role="status" className="text-sm text-slate-500">정산 정보를 확인하는 중입니다.</p>}
    {error && <p role="alert" className="text-sm text-red-700">정산 정보를 불러오지 못했습니다. 다시 조회해 주세요.</p>}
    {data && (!data.payment ? <p className="text-sm text-slate-600">이 의뢰의 결제 기록이 없습니다. 정산 대상을 확인해 주세요.</p> : <>
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <Field label="결제 상태" value={paymentLabels[data.payment.status]} />
        <Field label="정산 상태" value={settlementLabels[data.settlement.state]} />
        <Field label="결제 금액" value={formatAmount(data.payment.amount)} />
        {settlement?.expert_amount !== null && <Field label="전문가 정산 금액" value={formatAmount(settlement?.expert_amount ?? null)} />}
        {settlement?.platform_amount !== null && <Field label="진단매치 수수료" value={formatAmount(settlement?.platform_amount ?? null)} />}
        {settlement?.paid !== null && <Field label="지급 완료 금액" value={formatAmount(settlement?.paid ?? null)} />}
      </dl>
      {settlement?.state === 'AWAITING_RECEIPT' && <p className="text-sm leading-6 text-slate-600">의뢰인이 결과물 수령을 확정하면 최종 합의 금액의 90%가 전문가 정산 대상으로 등록됩니다.</p>}
      {settlement?.state === 'PENDING_EXTERNAL_PROVIDER' && <p className="rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-900">결과물 수령이 확정되어 정산 금액을 등록했습니다. 지급 서비스 연결 전까지 송금은 보류됩니다.</p>}
      {settlement?.state === 'PENDING_REVIEW' && <p className="text-sm text-slate-600">결과물 수령이 완료되었습니다. 정산 정보와 지급 조건을 확인하고 있습니다.</p>}
      {settlement?.state === 'ON_HOLD' && <p className="text-sm text-amber-800">정산 조건 확인이 필요해 지급을 보류했습니다. 관리자에게 문의해 주세요.</p>}
      {settlement?.state === 'PAID' && <p className="text-sm text-green-700">{settlement.simulated ? '모의 정산이 완료되었습니다. 실제 송금은 발생하지 않았습니다.' : '전문가 지급이 완료되었습니다.'}</p>}
    </>)}
    <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={isLoading} onClick={reload}>정산 새로고침</Button>{viewer === 'guest' && <Button size="sm" variant="outline" asChild><Link to={`/guest/payment/${encodeURIComponent(code)}`}>결제 내역 보기</Link></Button>}{viewer === 'expert' && <Button size="sm" variant="outline" asChild><Link to="/expert/settlements">내 정산 내역</Link></Button>}</div>
  </CardContent></Card>;
}
function Field({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-slate-500">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>;
}
