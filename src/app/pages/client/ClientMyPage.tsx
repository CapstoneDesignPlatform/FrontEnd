import { Link } from 'react-router-dom';
import { ArrowRight, Building2, ClipboardList, Plus, RefreshCw } from 'lucide-react';
import { getMyAnnouncements } from '../../../api/clientAnnouncements';
import { announcementStatus, announcementTitle, progressSteps } from '../../../api/clientAnnouncementsModel';
import type { AnnouncementSummary } from '../../../api/clientAnnouncementsModel';
import { Button } from '../../components/ui/button';
import { useAsyncData } from '../../hooks/useAsyncData';
import { QueryFeedback } from './AnnouncementViews';

function nextAction(project: AnnouncementSummary, selected: boolean) {
  if (project.status === 'CANCELLED') return '취소된 의뢰입니다. 상세에서 의뢰 내용을 확인할 수 있어요.';
  if (project.progress_step === 7) return '의뢰가 완료됐어요. 상세에서 진행 결과를 확인해 보세요.';
  if ([4, 5, 6].includes(project.progress_step ?? 0)) return '의뢰가 진행 중이에요. 의뢰 상세에서 진행 상황과 전문가 정보를 확인해 보세요.';
  if (selected) return '전문가 선정이 완료됐어요. 의뢰 상세에서 진행 상황을 확인해 보세요.';
  if (project.status === 'ACTIVE' && project.progress_step === 2) return '전문가의 입찰을 비교해 보세요. 의뢰를 마감한 뒤 전문가를 선정할 수 있어요.';
  if (project.status === 'CLOSED' && project.progress_step === 3) return '입찰이 마감됐어요. 함께 진행할 전문가를 선택해 주세요.';
  if (project.progress_step === 1) return '의뢰 상세에서 등록 정보와 다음 진행 단계를 확인해 주세요.';
  return '의뢰 상세에서 최신 진행 상황을 확인해 주세요.';
}

export function ClientMyPage() {
  const { data, error, isLoading, reload } = useAsyncData(getMyAnnouncements);
  const current = data?.current_announcement;
  const past = data?.past_announcements ?? [];
  const selected = current?.bids?.find(bid => bid.status === 'SELECTED') ?? current?.selected_bid;
  const currentUrl = current?.announcement_code ? `/client/projects/${encodeURIComponent(current.announcement_code)}` : null;
  const step = current?.progress_step;
  const stageLabel = current?.status === 'CANCELLED' ? '취소된 의뢰'
    : Number.isInteger(step) && step! >= 1 && step! <= progressSteps.length
      ? `${step}단계 · ${progressSteps[step! - 1]}` : '진행 단계 확인 필요';

  return <div className="space-y-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-slate-900">나의 의뢰 현황</h2><p className="mt-1 text-sm text-slate-500">현재 의뢰와 지난 진행 내역을 확인하세요.</p></div>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={reload} disabled={isLoading}><RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />새로고침</Button>
        <Button asChild className="bg-blue-600 text-white hover:bg-blue-700"><Link to="/client/create-project"><Plus aria-hidden="true" />새 의뢰 작성</Link></Button>
      </div>
    </div>
    <QueryFeedback loading={isLoading} error={error} retry={reload} />
    {!isLoading && !error && data && <>
      <div className="space-y-4">
        <section aria-labelledby="current-request" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <h3 id="current-request" className="flex items-center gap-2 text-sm font-semibold text-slate-700"><ClipboardList className="h-4 w-4 text-blue-600" aria-hidden="true" />현재 의뢰</h3>
            {current && <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">{announcementStatus(current)}</span>}
          </div>
          {current ? <div className="space-y-6 p-5 sm:p-6">
            <div><p className="text-xs text-slate-400">등록일 {current.registered_at}</p><h3 className="mt-2 break-keep text-xl font-semibold leading-relaxed text-slate-950">{announcementTitle(current)}</h3></div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-slate-500">현재 단계</span>
              <span className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">{stageLabel}</span>
            </div>
            <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
              <p className="mb-2 text-xs font-semibold text-blue-600">다음 할 일</p>
              <p className="text-sm leading-relaxed text-slate-700">{nextAction(current, !!selected)}</p>
              {currentUrl && <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" asChild className="bg-blue-600 text-white hover:bg-blue-700"><Link to={currentUrl}>의뢰 상세보기<ArrowRight aria-hidden="true" /></Link></Button>
              </div>}
              {!currentUrl && <p className="mt-2 text-xs text-slate-500">상세 정보를 확인할 수 없습니다. 새로고침 후 다시 확인해 주세요.</p>}
            </div>
          </div> : <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
            <span className="mb-4 rounded-full bg-blue-50 p-4 text-blue-500"><ClipboardList className="h-7 w-7" aria-hidden="true" /></span>
            <p className="font-semibold text-slate-900">새로운 의뢰를 시작해 보세요</p><p className="mt-2 text-sm text-slate-500">현재 진행 중인 의뢰가 없습니다.</p>
            <Button variant="outline" asChild className="mt-5"><Link to="/client/create-project">의뢰 작성하기<ArrowRight aria-hidden="true" /></Link></Button>
          </div>}
        </section>
          <Link to="/client/mypage/company-info" className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 transition-colors hover:bg-slate-100 focus-visible:outline-blue-600">
            <Building2 className="h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" /><div className="flex-1"><p className="text-sm font-semibold text-slate-700">기업 정보 관리</p><p className="mt-1 text-xs text-slate-500">회사 정보와 연락처 확인</p></div><ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </Link>
      </div>
      <section aria-labelledby="past-requests" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6"><h3 id="past-requests" className="text-base font-semibold text-slate-900">이전 의뢰 <span className="ml-1 text-sm font-normal text-slate-400">{past.length}건</span></h3><Link to="/client/projects" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-blue-600">전체 의뢰 보기<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link></div>
        {past.length ? <ul className="divide-y divide-slate-100">{past.map(project => <li key={project.id} className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0"><div className="flex items-center gap-2 text-xs"><span className="rounded bg-slate-100 px-2 py-1 text-slate-600">{announcementStatus(project)}</span><span className="text-slate-400">{project.registered_at}</span></div><p className="mt-2 break-words text-sm font-medium text-slate-800">{announcementTitle(project)}</p></div>
          {project.announcement_code ? <Button variant="ghost" size="sm" className="self-start sm:self-center" asChild><Link to={`/client/projects/${encodeURIComponent(project.announcement_code)}`}>상세보기<ArrowRight aria-hidden="true" /></Link></Button> : <span className="text-xs text-slate-400">상세 조회 준비 중</span>}
        </li>)}</ul> : <div className="px-6 py-10 text-center"><p className="text-sm text-slate-500">이전 의뢰 내역이 없습니다.</p><p className="mt-1 text-xs text-slate-400">지난 의뢰는 이곳에서 다시 확인할 수 있어요.</p></div>}
      </section>
    </>}
  </div>;
}
