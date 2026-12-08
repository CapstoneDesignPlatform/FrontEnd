import { DeliverablesCard } from '../../components/common/DeliverablesCard';
import { ServiceSettlementCard } from '../../components/common/ServiceSettlementCard';
import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getSelectedJob } from '../../../api/selectedJob';
import { clientProgressSteps, formatAmount } from '../../../api/clientAnnouncementsModel';
import { ExpertRequestInfo } from '../../components/expert/ExpertRequestInfo';
import { useAsyncData } from '../../hooks/useAsyncData';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { RequestTitleCard } from '../../components/common/RequestTitleCard';
import { RequestProgressCard } from '../../components/common/RequestProgressCard';


export function SelectedJobManage() {
  const { id = '' } = useParams();
  return <SelectedJobContent key={id} code={id} />;
}

function SelectedJobContent({ code }: { code: string }) {
  const load = useCallback(() => getSelectedJob(code), [code]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  return <div className="space-y-6">
    <div className="flex flex-wrap justify-between gap-3">
      <h1 className="text-2xl font-bold">선정 의뢰 상세</h1>
      <div className="flex gap-2"><Button variant="outline" onClick={reload} disabled={isLoading}>새로고침</Button><Button variant="outline" asChild><Link to="/expert/dashboard">마이페이지로</Link></Button></div>
    </div>
    {isLoading && <p role="status" className="text-slate-500">선정 의뢰 정보를 불러오는 중입니다.</p>}
    {error && <div role="alert" className="space-y-3 rounded-lg border p-4"><p>{error.message}</p><Button variant="outline" onClick={reload}>다시 조회</Button></div>}
    {!isLoading && !error && data && <>
      <RequestProgressCard labels={clientProgressSteps} status={data.status ?? ''} progressStep={data.progressStep} />
      {data.status !== 'CANCELLED' && <ServiceSettlementCard code={code} step={data.progressStep ?? 0} viewer="expert" />}
      {data.status !== "CANCELLED" && <DeliverablesCard code={code} viewer="expert" step={data.progressStep ?? 0} reload={reload} />}
      <RequestTitleCard status={data.status === 'CANCELLED' ? '취소된 의뢰' : '선정된 의뢰'} title={data.job.title || '의뢰 정보'} code={data.job.announcementCode} registeredAt={data.job.createdAt} />
      <ExpertRequestInfo request={data.job} />
      <Card><CardHeader><CardTitle>입찰 및 낙찰 정보</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-3">
        <Field label="입찰 일시" value={data.ownBid.submittedAt?.replace('T', ' ')} />
        <Field label="입찰 금액" value={formatAmount(data.ownBid.amount)} />
        <Field label="낙찰 금액 (최종 합의 금액)" value={formatAmount(data.finalAmount)} />
      </dl></CardContent></Card>

    </>}
  </div>;
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return <div><dt className="text-sm text-slate-500">{label}</dt><dd className="mt-1 break-words font-medium">{value || '미제공'}</dd></div>;
}
