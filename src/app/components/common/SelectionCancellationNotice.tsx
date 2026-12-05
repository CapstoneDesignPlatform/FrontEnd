import { useId, useRef, useState } from 'react';
import { ChevronRight, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { AnnouncementDetail } from '../../../api/clientAnnouncementsModel';
import { cancelMyExpertSelection } from '../../../api/clientAnnouncements';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';

const reasons = ['일정이 맞지 않아요', '진행 조건을 다시 협의하고 싶어요', '다른 전문가와 진행하고 싶어요', '직접 입력'];

export function SelectionCancellationNotice({ project, onChanged }: {
  project: AnnouncementDetail;
  onChanged: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const reasonId = useId();
  const errorId = useId();
  const [choice, setChoice] = useState('');
  const [detail, setDetail] = useState('');
  const { isPending, error, reset, run } = useAsyncAction(cancelMyExpertSelection, {
    onSuccess: () => {
      dialogRef.current?.close();
      toast.success('선정을 취소했어요. 입찰 목록에서 전문가를 다시 선택해 주세요.');
      onChanged();
    },
  });
  const selected = project.bids.filter(bid => bid.status === 'SELECTED');
  // Older selections may already be at step 4; the server checks payment attempts.
  if (selected.length !== 1 || project.status !== 'CLOSED'
    || (project.progress_step !== 3 && project.progress_step !== 4)) return null;
  const expert = selected[0];
  const bidId = expert.bid_id;
  const round = project.selection_round;
  const validSelection = Number.isSafeInteger(bidId) && Number(bidId) > 0
    && Number.isSafeInteger(round) && Number(round) > 0;
  const reason = choice === '직접 입력' ? detail.trim() : [choice, detail.trim()].filter(Boolean).join(' — ');
  const canSubmit = validSelection && !!choice && !!reason && reason.length <= 500 && !isPending;

  return <>
    <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-700">전문가 변경</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">선정 취소 후 다른 전문가를 선택할 수 있어요.</p>
          {!validSelection && <p role="status" className="mt-2 text-sm text-amber-700">선정 정보를 확인하지 못했어요. 새로고침 후 다시 시도해 주세요.</p>}
        </div>
      <Button type="button" variant="ghost" size="sm" className="self-start text-slate-600 hover:bg-slate-50 hover:text-slate-900 sm:self-center" aria-haspopup="dialog" disabled={!validSelection} onClick={() => {
        setChoice(''); setDetail(''); reset(); dialogRef.current?.showModal();
      }}>선정 취소 <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" /></Button>
    </div>

    <dialog ref={dialogRef} aria-labelledby={titleId} aria-describedby={descriptionId}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/40"
      onCancel={event => { if (isPending) event.preventDefault(); }}>
      <form className="p-5 sm:p-6" onSubmit={event => {
        event.preventDefault();
        if (canSubmit) void run(project.announcement_code, bidId!, round!, reason);
      }}>
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-xl font-semibold">전문가 선정을 취소할까요?</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="닫기" disabled={isPending} onClick={() => dialogRef.current?.close()}><X aria-hidden="true" /></Button>
        </div>
        <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-slate-500">의뢰는 그대로 유지되고, 전문가를 다시 선택할 수 있어요.</p>
        <div className="my-5 rounded-xl bg-slate-50 p-4">
          <p className="text-xs text-slate-500">현재 선정된 전문가</p>
          <p className="mt-1 font-semibold">{expert.expert_name || '선정된 전문가'}</p>
          {expert.business_name && <p className="mt-1 text-sm text-slate-500">{expert.business_name}</p>}
        </div>
        <fieldset disabled={isPending} className="space-y-2">
          <legend className="mb-3 text-sm font-medium">취소 사유를 알려주세요 <span className="text-slate-400">(필수)</span></legend>
          {reasons.map(item => <label key={item} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition-colors ${choice === item ? 'border-blue-300 bg-blue-50 text-blue-900' : 'border-slate-200 hover:bg-slate-50'}`}>
            <input type="radio" name={reasonId} value={item} checked={choice === item} onChange={() => { setChoice(item); reset(); }} className="h-4 w-4 accent-blue-600" />{item}
          </label>)}
        </fieldset>
        {choice && <div className="mt-4 space-y-2">
          <label htmlFor={reasonId} className="text-sm font-medium">{choice === '직접 입력' ? '취소 사유' : '추가로 알려주실 내용 (선택)'}</label>
          <Textarea id={reasonId} value={detail} disabled={isPending} maxLength={450} required={choice === '직접 입력'} onChange={event => { setDetail(event.target.value); reset(); }} placeholder="간단하게 적어 주세요." className="min-h-24 bg-white" />
          <p className="text-right text-xs text-slate-400">{detail.length}/450</p>
        </div>}
        <div className="mt-5 space-y-1 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-500">
          <p>이번 선정으로 제외됐던 전문가도 다시 선택할 수 있어요.</p>
          <p>새로운 입찰을 받지는 않으며, 결제를 시도한 이후에는 취소가 제한돼요.</p>
        </div>
        {error && <p id={errorId} role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error.message || '선정을 취소하지 못했어요. 잠시 후 다시 시도해 주세요.'}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" disabled={isPending} onClick={() => dialogRef.current?.close()}>선정 유지하기</Button>
          <Button type="submit" variant="destructive" disabled={!canSubmit} aria-describedby={error ? errorId : undefined}>
            {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}{isPending ? '취소하고 있어요…' : '선정 취소하기'}
          </Button>
        </div>
      </form>
    </dialog>
  </>;
}
