import { announcementCapital } from '../../../api/clientAnnouncementsModel';
import { DeliverablesCard } from '../../components/common/DeliverablesCard';
import { ServiceSettlementCard } from '../../components/common/ServiceSettlementCard';
import { clientProgressSteps } from "../../../api/clientAnnouncementsModel";
import { TemporaryPayment } from '../../components/common/TemporaryPayment';
import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { RequestTitleCard } from '../../components/common/RequestTitleCard';
import { getMyAnnouncementDetail } from '../../../api/clientAnnouncements';
import { announcementStatus, announcementTitle, formatAmount } from '../../../api/clientAnnouncementsModel';
import { RequestProgressCard } from '../../components/common/RequestProgressCard';
import { useAsyncData } from '../../hooks/useAsyncData';
import { BidSummary, QueryFeedback } from './AnnouncementViews';

export function ProjectDetail() {
  const { id = '' } = useParams();
  return <DetailContent key={id} code={id} />;
}

function DetailContent({ code }: { code: string }) {
  const [paying, setPaying] = useState(false);
  const load = useCallback(() => getMyAnnouncementDetail(code), [code]);
  const { data: project, error, isLoading, reload } = useAsyncData(load);
  const selectedBids = project?.bids.filter(bid => bid.status === 'SELECTED' || bid.result === 'SELECTED') ?? [];
  const hasSelection = selectedBids.length > 0 || (project?.progress_step ?? 0) >= 4;
  return <div className="space-y-6"><div className="flex flex-wrap justify-between gap-3"><h1 className="text-3xl">의뢰 상세</h1><div className="flex gap-2"><Button variant="outline" onClick={reload} disabled={isLoading || paying}>새로고침</Button><Button variant="outline" asChild><Link to="/client/projects">목록으로</Link></Button></div></div>
    <QueryFeedback loading={isLoading} error={error} retry={reload} />
    {!isLoading && !error && project && <>
      <RequestProgressCard labels={clientProgressSteps} status={project.status} progressStep={project.progress_step} />
      <TemporaryPayment project={project} viewer="member" reload={reload} onBusyChange={setPaying} />
      {project.status !== 'CANCELLED' && <ServiceSettlementCard code={code} step={project.progress_step ?? 0} viewer="member" />}
      {project.status !== "CANCELLED" && <DeliverablesCard code={code} viewer="member" step={project.progress_step ?? 0} completionNote={project.service_completion_note} completedAt={project.service_completed_at} reload={reload} />}
      <RequestTitleCard status={announcementStatus(project)} title={announcementTitle(project)} code={project.announcement_code} registeredAt={project.registered_at} />
      <div className="grid gap-6 lg:grid-cols-2"><InfoCard title="의뢰 정보" fields={[
        ['업종', project.industry], ['의뢰 목적', project.purpose], ['필요 면허', project.required_license], ['사업자 유형', project.business_owner_type], ['현재 업종', project.current_industry], ['총자산', formatAmount(project.capital_scale, '억원')],
      ]} /><InfoCard title="의뢰 기업 정보" fields={[
        ['회사명', project.client_info.company_name], ['사업자등록번호', project.client_info.business_number], ['대표자', project.client_info.representative_name], ['주소', project.client_info.address], ['연락처', project.client_info.contact], ['이메일', project.client_info.email], ['설립일', project.client_info.founded_date], ['자본금', formatAmount(announcementCapital(project), '억원')],
      ]} /></div>
      <Card>
        <CardHeader><CardTitle>{hasSelection ? '선정 전문가' : '입찰·선정 정보'}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <BidSummary progressStep={project.progress_step} bids={hasSelection ? selectedBids : project.bids} />
          {!hasSelection && project.status !== 'CANCELLED' && <>
            {(project.progress_step ?? 0) < 3 && <p className="text-sm text-slate-500">현재 입찰 정보는 아래 입찰 비교·선정 화면에서 확인할 수 있습니다.</p>}
            <Button asChild><Link to={`/client/projects/${encodeURIComponent(code)}/bids`}>입찰 비교·선정</Link></Button>
          </>}
        </CardContent>
      </Card>
    </>}
  </div>;
}

function InfoCard({ title, fields }: { title: string; fields: [string, string | null | undefined][] }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent><dl className="grid gap-4 sm:grid-cols-2">{fields.map(([label, value]) => <div key={label}><dt className="text-sm text-slate-500">{label}</dt><dd className="mt-1 break-words">{value || '미제공'}</dd></div>)}</dl></CardContent></Card>;
}
