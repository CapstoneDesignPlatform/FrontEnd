import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { getMyAnnouncementDetail } from '../../../api/clientAnnouncements';
import { announcementStatus, announcementTitle, formatAmount } from '../../../api/clientAnnouncementsModel';
import { SelectionCancellationNotice } from '../../components/common/SelectionCancellationNotice';
import { RequestProgressCard } from '../../components/common/RequestProgressCard';
import { useAsyncData } from '../../hooks/useAsyncData';
import { BidSummary, QueryFeedback } from './AnnouncementViews';

export function ProjectDetail() {
  const { id = '' } = useParams();
  return <DetailContent key={id} code={id} />;
}

function DetailContent({ code }: { code: string }) {
  const load = useCallback(() => getMyAnnouncementDetail(code), [code]);
  const { data: project, error, isLoading, reload } = useAsyncData(load);
  return <div className="mx-auto w-full max-w-6xl space-y-5 pb-10 sm:space-y-6">
    <header className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link to="/client/projects" className="text-sm text-slate-600 hover:underline">← 내 의뢰 목록</Link>
        <Button variant="outline" size="sm" onClick={reload} disabled={isLoading}>새로고침</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight sm:text-3xl">
          {project ? announcementTitle(project) : '의뢰 상세'}
        </h1>
        {project && <Badge variant="outline">{announcementStatus(project)}</Badge>}
      </div>
      {project && <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-500">
        <span className="break-all">의뢰 코드 {project.announcement_code}</span>
        <span>등록일 {project.registered_at}</span>
      </div>}
    </header>
    <QueryFeedback loading={isLoading} error={error} retry={reload} />
    {!isLoading && !error && project && <>
      <RequestProgressCard status={project.status} progressStep={project.progress_step} />
      <Card className="min-w-0">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>입찰 및 전문가 관리</CardTitle>
            <Button asChild size="sm"><Link to={`/client/projects/${encodeURIComponent(code)}/bids`}>입찰 비교·선정</Link></Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <BidSummary bids={project.bids} />
          <SelectionCancellationNotice project={project} onChanged={reload} />
        </CardContent>
      </Card>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <InfoCard title="의뢰 정보" fields={[
        ['업종', project.industry], ['의뢰 목적', project.purpose], ['필요 면허', project.required_license], ['사업자 유형', project.business_owner_type], ['현재 업종', project.current_industry], ['자본 규모', formatAmount(project.capital_scale, '억원')],
      ]} /><InfoCard title="의뢰 기업 정보" fields={[
        ['회사명', project.client_info.company_name], ['사업자등록번호', project.client_info.business_number], ['대표자', project.client_info.representative_name], ['주소', project.client_info.address], ['연락처', project.client_info.contact], ['이메일', project.client_info.email], ['설립일', project.client_info.founded_date], ['자본금', formatAmount(project.client_info.capital, '억원')],
      ]} /></div>
    </>}
  </div>;
}

function InfoCard({ title, fields }: { title: string; fields: [string, string | null | undefined][] }) {
  return <Card className="min-w-0">
    <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
    <CardContent>
      <dl className="divide-y divide-slate-100">
        {fields.map(([label, value]) => <div key={label} className="grid grid-cols-[5.75rem_minmax(0,1fr)] gap-3 py-2.5 text-sm leading-6 first:pt-0 last:pb-0">
          <dt className="text-slate-500">{label}</dt>
          <dd className="[overflow-wrap:anywhere] text-slate-900">{value || '미제공'}</dd>
        </div>)}
      </dl>
    </CardContent>
  </Card>;
}
