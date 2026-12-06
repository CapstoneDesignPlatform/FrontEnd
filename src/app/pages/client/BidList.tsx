import { TemporaryPayment } from '../../components/common/TemporaryPayment';
import { useCallback, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CircleAlert, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { closeMyAnnouncement, getMyBiddingDetail, selectMyExpert } from '../../../api/clientAnnouncements';
import { announcementStatus, announcementTitle } from '../../../api/clientAnnouncementsModel';
import { useAsyncData } from '../../hooks/useAsyncData';
import { ExpertSelection } from './ExpertSelection';
import { QueryFeedback } from './AnnouncementViews';

export function BidList() {
  const { id = '' } = useParams();
  return <BiddingContent key={id} code={id} />;
}

function BiddingContent({ code }: { code: string }) {
  const navigate = useNavigate();
  const load = useCallback(() => getMyBiddingDetail(code), [code]);
  const { data: project, error, isLoading, reload } = useAsyncData(load);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const lock = useRef(false);
  const detailPath = `/client/projects/${encodeURIComponent(code)}`;
  const hasSelection = project?.bids.some(bid => bid.status === 'SELECTED' || bid.result === 'SELECTED') || (project?.progress_step ?? 0) >= 4;
  const disabled = isLoading || saving || !!error;

  async function update(action: () => Promise<void>, completed?: () => void) {
    if (disabled || lock.current) return;
    lock.current = true;
    setSaving(true);
    setActionError('');
    try {
      await action();
      if (completed) completed();
      else reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '요청을 처리하지 못했습니다.');
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return <div className="registration-theme space-y-6 pb-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <Link to={detailPath} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-600 hover:text-primary"><ArrowLeft className="size-4" />의뢰 상세로</Link>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{hasSelection ? '함께할 전문가' : '함께할 전문가를 선택하세요'}</h1>
        <p className="mt-2 text-sm text-slate-600">{hasSelection ? '선정한 전문가와 의뢰를 진행하세요.' : '도착한 제안을 비교하고, 전문가와 협의한 금액으로 확정하세요.'}</p>
      </div>
      <Button variant="outline" disabled={disabled} onClick={reload}><RefreshCw className={isLoading ? 'motion-safe:animate-spin' : ''} />새로고침</Button>
    </div>
    {actionError && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><CircleAlert className="size-5 shrink-0" /><div>{actionError}<Button variant="link" onClick={reload} disabled={saving}>진행 상태 다시 조회</Button></div></div>}
    <QueryFeedback loading={isLoading} error={error} retry={reload} />
    {!isLoading && !error && project && <>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-5 py-4">
        <div className="min-w-0"><p className="font-semibold text-slate-900 [overflow-wrap:anywhere]">{announcementTitle(project)}</p><p className="mt-1 break-all text-xs text-slate-500">의뢰 코드 {code}</p></div>
        <Badge variant="outline" className="border-slate-200 bg-white text-slate-700">{announcementStatus(project)}</Badge>
      </div>
      {project.status === 'CANCELLED' && <p className="rounded-lg bg-slate-100 p-4 text-sm text-slate-600">취소된 의뢰입니다.</p>}
      {project.progress_step === 1 && <p className="rounded-lg bg-slate-100 p-4 text-sm text-slate-600">의뢰 상세에서 기업 정보를 완성해 주세요.</p>}
      <TemporaryPayment project={project} viewer="member" reload={reload} disabled={disabled} onBusyChange={setSaving} />
      <ExpertSelection project={project} disabled={disabled} busy={saving} detailPath={detailPath}
        onClose={() => void update(() => closeMyAnnouncement(code))}
        onSelect={(bidId, finalAmount) => void update(() => selectMyExpert(code, bidId, finalAmount), () => navigate(detailPath))} />
    </>}
  </div>;
}
