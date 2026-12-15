import { canViewBidContact } from "../../../api/clientBidRules";
import { BidExpertDetailButton } from '../../components/common/BidExpertDetailButton';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, Handshake, Loader2, Mail, Phone, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Badge } from '../../components/ui/badge';
import { canChooseExpertCandidate, canCloseBidding, canSelectExpert, compareBidAmounts } from '../../../api/clientBidRules';
import { formatAmount, type AnnouncementDetail } from '../../../api/clientAnnouncementsModel';
import { formatBidAmountInKorean, parseBidAmount } from '../../utils/bidAmount';

type Props = {
  project: AnnouncementDetail;
  disabled: boolean;
  busy: boolean;
  onClose: () => void;
  onSelect: (bidId: number, finalAmount: number) => void;
  detailPath?: string;
};

export function ExpertSelection({ project, disabled, busy, onClose, onSelect, detailPath }: Props) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const selectionPanel = useRef<HTMLElement>(null);
  const bids = [...project.bids].sort(compareBidAmounts);
  const hasSelection = bids.some(bid => bid.status === 'SELECTED' || bid.result === 'SELECTED') || (project.progress_step ?? 0) >= 4;
  const visibleBids = hasSelection ? bids.filter(bid => bid.status === 'SELECTED' || bid.result === 'SELECTED') : bids;
  const selected = bids.find(bid => bid.bid_id === selectedId);
  const parsedAmount = parseBidAmount(amount);
  const validAmount = parsedAmount !== null && parsedAmount > 0;
  const reviewing = project.status === 'ACTIVE' && project.progress_step === 2;
  const selecting = project.status === 'CLOSED' && project.progress_step === 3;
  return <div className="registration-theme">
      <div className={hasSelection ? '' : 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]'}>
        <section aria-label={hasSelection ? '선정 전문가' : '입찰 전문가 목록'} className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><Users className="size-5 text-primary" />{hasSelection ? '선정 전문가' : `도착한 제안 ${bids.length}건`}</h2>{!hasSelection && !!bids.length && <span className="text-xs text-slate-500">입찰 금액 낮은 순</span>}</div>
          <p className="text-sm text-slate-600">{canViewBidContact(project.progress_step) ? "전문가 상세보기에서 전화번호를 확인하고 최종 금액을 협의해 주세요." : "입찰 마감 후 전문가 상세보기에서 전화번호가 공개됩니다."}</p>
          {!visibleBids.length && <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center"><Users className="mx-auto mb-3 size-8 text-slate-400" /><p className="font-medium text-slate-700">{hasSelection ? '선정 전문가 정보를 불러오지 못했습니다.' : '아직 도착한 제안이 없습니다.'}</p><p className="mt-2 text-sm text-slate-500">{hasSelection ? '새로고침해 다시 확인해 주세요.' : '전문가가 입찰하면 이곳에서 비교할 수 있습니다.'}</p></div>}
          {visibleBids.map((bid, index) => {
            const active = selecting && selectedId === bid.bid_id;
            const chosen = bid.status === 'SELECTED' || bid.result === 'SELECTED';
            const canChoose = canChooseExpertCandidate(project, bid) && Number.isSafeInteger(bid.bid_id) && (bid.bid_id ?? 0) > 0;
            return <article key={bid.bid_id ?? index} className={`min-w-0 rounded-xl border bg-white p-5 transition-[border-color,box-shadow,transform] duration-200 motion-reduce:transition-none sm:p-6 ${active ? 'border-primary shadow-md ring-1 ring-primary' : 'border-slate-200'} ${canChoose && !disabled ? 'hover:border-primary/50 hover:shadow-sm' : ''}`}>
              <div className="flex items-start gap-3">
                <div aria-hidden="true" className={`flex size-11 shrink-0 items-center justify-center rounded-full text-lg font-semibold ${active || chosen ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600'}`}>{chosen ? <Check className="size-5" /> : (bid.expert_name || '전').slice(0, 1)}</div>
                <div className="min-w-0 flex-1"><h3 className="break-words text-lg font-semibold text-slate-900">{bid.expert_name || '이름 미제공'}</h3><p className="mt-0.5 break-words text-sm text-slate-500">{bid.business_name || '업체명 미제공'}</p></div>
                {(active || chosen) && <Badge className="bg-primary/10 text-primary">{chosen ? '선정 완료' : '선택 중'}</Badge>}
              </div>
              <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-4">
                <div><p className="text-xs text-slate-500">{chosen ? '최종 합의 금액' : '제안 금액'}</p><p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{formatAmount(chosen ? bid.final_amount : bid.bid_amount)}</p></div>
                <BidExpertDetailButton expertUserId={bid.expert_user_id} showContact={canViewBidContact(project.progress_step)} />
                {canChoose && <Button className="min-h-10 min-w-32" variant={active ? 'default' : 'outline'} disabled={disabled} aria-pressed={active} onClick={() => {
                  setSelectedId(bid.bid_id!);
                  setAmount(bid.bid_amount == null ? '' : String(bid.bid_amount));
                  if (window.matchMedia('(max-width: 1023px)').matches) {
                    requestAnimationFrame(() => {
                      selectionPanel.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
                      selectionPanel.current?.focus({ preventScroll: true });
                    });
                  }
                }}>{active ? <><Check />선택한 전문가</> : <>이 전문가 선택<ArrowRight /></>}</Button>}
                {!canChoose && !chosen && <span className="text-sm text-slate-500">{{ REJECTED: '미선정', WITHDRAWN: '철회된 입찰' }[bid.status ?? ''] || (reviewing && bid.status === 'PENDING' ? '입찰 마감 후 선택할 수 있습니다.' : '선택할 수 없는 제안입니다.')}</span>}
              </div>
              {chosen && project.progress_step === 3 && <p className="mt-4 text-sm text-slate-500">입찰 마감 후 전문가 상세보기에서 전화번호를 확인하고 최종 금액을 협의할 수 있습니다.</p>}
              {chosen && (project.progress_step ?? 0) >= 4 && (bid.phone || bid.email) && <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
                {bid.phone && <span className="inline-flex items-center gap-2 break-all"><Phone className="size-4 shrink-0" />{bid.phone}</span>}
                {bid.email && <span className="inline-flex items-center gap-2 break-all"><Mail className="size-4 shrink-0" />{bid.email}</span>}
              </div>}
            </article>;
          })}
          {hasSelection && detailPath && <Button asChild className="min-h-11"><Link to={detailPath}>의뢰 진행 보기<ArrowRight /></Link></Button>}
        </section>
        {!hasSelection && (reviewing || selecting) && <aside ref={selectionPanel} tabIndex={-1} aria-label={reviewing ? '입찰 검토' : '전문가 선정'} className="min-w-0 scroll-mt-6 outline-none lg:sticky lg:top-6">
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-slate-50/70">
              <CardTitle className="flex items-center gap-2 text-lg"><Handshake className="size-5 text-primary" />{reviewing ? '입찰 검토' : '전문가 선정'}</CardTitle>
              <p className="text-sm leading-relaxed text-slate-600">{reviewing ? '제안을 살펴본 후 입찰을 마감하면 전문가 선택과 최종 합의 금액 입력을 진행할 수 있습니다.' : '선택한 전문가와 최종 합의 금액을 확인해 주세요.'}</p>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              {selecting && (selected && canChooseExpertCandidate(project, selected) ? <div key={selectedId} className="space-y-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200">
                <div className="rounded-lg bg-primary/5 p-4"><p className="text-xs font-medium text-primary">선택한 전문가</p><p aria-live="polite" className="mt-1 break-words font-semibold text-slate-900">{selected.expert_name || '이름 미제공'}</p><p className="mt-1 break-words text-sm text-slate-500">{selected.business_name || '업체명 미제공'}</p><p className="mt-3 text-sm text-slate-600">제안 금액 <span className="float-right font-medium text-slate-900">{formatAmount(selected.bid_amount)}</span></p></div>
                <div className="space-y-2">
                  <label htmlFor="final-amount" className="text-sm font-semibold text-slate-900">최종 합의 금액</label>
                  <div className="relative"><Input id="final-amount" className="h-12 pr-10 text-lg font-semibold" inputMode="numeric" value={amount} disabled={disabled} onChange={event => setAmount(event.target.value)} aria-invalid={!!amount && !validAmount} aria-describedby="amount-preview amount-help" /><span className="absolute right-4 top-3 text-sm text-slate-500">원</span></div>
                  <p id="amount-preview" aria-live="polite" className="min-h-5 text-xs text-primary">{formatBidAmountInKorean(amount)}</p>
                  <p id="amount-help" className="text-xs leading-relaxed text-slate-500">전문가와 협의한 금액을 입력해 주세요. 1원부터 9,999,999,999,999원까지 입력할 수 있습니다.</p>
                  {amount && !validAmount && <p role="alert" className="text-xs text-red-700">금액을 범위 내의 숫자로 입력해 주세요.</p>}
                </div>
              </div> : <div className="rounded-lg border border-dashed border-slate-200 px-4 py-7 text-center"><Users className="mx-auto mb-2 size-7 text-slate-400" /><p className="text-sm text-slate-600">제안 카드에서 전문가를 선택해 주세요.</p></div>)}
              {reviewing ? <div className="space-y-2">
                <Button className="min-h-11 w-full" disabled={disabled || !canCloseBidding(project, bids)} onClick={onClose}>{busy ? <Loader2 className="motion-safe:animate-spin" /> : null}입찰 마감하고 선정하기<ArrowRight /></Button>
                <p className="text-xs leading-relaxed text-slate-500">마감하면 추가 입찰을 받지 않고 전문가 선정 단계로 이동합니다.</p>
              </div> : <div className="space-y-2">
                <Button className="min-h-11 w-full" disabled={disabled || !selected || !canSelectExpert(project, selected) || !validAmount} onClick={() => {
                  if (selected?.bid_id && parsedAmount && canSelectExpert(project, selected)) {
                    const bidId = selected.bid_id;
                    onSelect(bidId, parsedAmount);
                  }
                }}>{busy ? <Loader2 className="motion-safe:animate-spin" /> : <CheckCircle2 />}전문가 선정 확정</Button>
                <p className="text-xs leading-relaxed text-slate-500">확정하면 선택한 전문가와 진단을 시작합니다.</p>
              </div>}
            </CardContent>
          </Card>
        </aside>}
      </div>
  </div>;
}
