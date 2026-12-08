import { Link } from 'react-router-dom';
import type { AnnouncementDetail } from '../../../api/clientAnnouncementsModel';
import { formatAmount } from '../../../api/clientAnnouncementsModel';
import { selectedPaymentBid } from '../../../api/paymentModel';
import { Button } from '../ui/button';

/** Kept at the existing request-detail entry point; never calls a test stage-transition API. */
export function TemporaryPayment({ project, viewer, disabled = false }: {
  project: AnnouncementDetail; viewer: 'member' | 'guest'; reload?: () => void;
  disabled?: boolean; onBusyChange?: (busy: boolean) => void;
}) {
  if (project.status !== 'CLOSED' || project.progress_step !== 3) return null;
  const bid = selectedPaymentBid(project);
  return <section aria-label="진단 서비스 결제" className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
    <h2 className="font-semibold">진단 서비스 결제</h2>
    {viewer === 'guest' ? <p className="text-sm text-slate-600">비회원 의뢰 결제는 준비 중입니다. 결제 지원 전에는 진단을 시작할 수 없습니다.</p> : <>
      <p className="text-sm leading-6 text-slate-600">{bid ? `최종 합의 금액 ${formatAmount(bid.final_amount)}을 결제하면 진단이 시작됩니다.` : '전문가 한 명과 최종 합의 금액을 확인한 후 결제할 수 있습니다.'}</p>
      {bid && !disabled ? <Button asChild><Link to={`/payment/${encodeURIComponent(project.announcement_code)}`}>결제</Link></Button> : <Button disabled>결제</Button>}
    </>}
  </section>;
}
