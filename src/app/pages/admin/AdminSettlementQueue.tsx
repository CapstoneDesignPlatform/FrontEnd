import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, RefreshCw, Wallet } from 'lucide-react';
import { getSettlementQueue, queueLabels, type QueueStatus } from '../../../api/admin/settlementQueue';
import { formatAmount } from '../../../api/clientAnnouncementsModel';
import { useAsyncData } from '../../hooks/useAsyncData';
import { Button } from '../../components/ui/button';

export function AdminSettlementQueue() {
  const [params, setParams] = useSearchParams();
  const status: QueueStatus = params.get('status') === 'COMPLETED' ? 'COMPLETED' : 'PENDING';
  const [page, setPage] = useState(0);
  const load = useCallback(() => getSettlementQueue(status, page), [status, page]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  function switchTab(value: QueueStatus) { setPage(0); setParams(value === 'PENDING' ? {} : { status: value }); }
  return <div className="space-y-6 py-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="mb-2 flex items-center gap-2 text-sm text-blue-600"><Wallet size={17} />전문가 정산 관리</p><h1 className="text-2xl font-bold">{status === 'PENDING' ? '정산 대기 목록' : '종료된 의뢰'}</h1><p className="mt-2 text-sm text-slate-600">수령이 확정된 의뢰의 정산 정보를 확인하고 전문가에게 지급합니다.</p></div><Button variant="outline" disabled={isLoading} onClick={reload}><RefreshCw size={15} />새로고침</Button></header>
    <nav aria-label="정산 목록 구분" className="flex gap-2 border-b pb-3">{([{ value: 'PENDING', label: '정산 대기 목록' }, { value: 'COMPLETED', label: '종료된 의뢰' }] as const).map(tab => <Button key={tab.value} variant={status === tab.value ? 'default' : 'outline'} aria-current={status === tab.value ? 'page' : undefined} onClick={() => switchTab(tab.value)}>{tab.label}</Button>)}</nav>
    <p className="rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm leading-6 text-blue-900">{status === 'PENDING' ? '대기·보류·지급 처리 중인 의뢰입니다. 정산 상세에서 등록 계좌와 지급 조건을 확인할 수 있습니다.' : '정산 완료가 확인된 의뢰입니다. 테스트 결제의 모의 정산은 별도로 표시합니다.'}</p>
    {isLoading && <p role="status" className="py-10 text-center text-slate-500">정산 의뢰를 불러오는 중입니다.</p>}
    {error && <div role="alert" className="space-y-3 rounded-lg border border-red-200 p-4"><p>정산 목록을 불러오지 못했습니다.</p><Button variant="outline" onClick={reload}>다시 조회</Button></div>}
    {!isLoading && !error && data && <>
      <p className="text-sm text-slate-600">총 {data.total.toLocaleString('ko-KR')}건</p>
      <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[1000px] text-left text-sm"><caption className="sr-only">{status === 'PENDING' ? '정산 대기 의뢰 목록' : '정산 완료로 종료된 의뢰 목록'}</caption><thead className="bg-slate-50"><tr>{['의뢰', '의뢰인 / 회사', '전문가', '전문가 정산금', '지급 완료', '남은 정산금', '상태', '관리'].map(label => <th scope="col" key={label} className="whitespace-nowrap px-4 py-3 font-medium text-slate-600">{label}</th>)}</tr></thead><tbody>
      {data.items.length === 0 ? <tr><td colSpan={8} className="py-14 text-center text-slate-500">{data.total > 0 ? '현재 페이지에 의뢰가 없습니다. 이전 페이지를 확인해 주세요.' : status === 'PENDING' ? '정산 대기 중인 의뢰가 없습니다.' : '정산이 완료된 의뢰가 없습니다.'}</td></tr> : data.items.map(row => <tr key={row.payment_id} className="border-t hover:bg-slate-50"><td className="px-4 py-4"><Link className="font-medium text-blue-700 hover:underline" to={`/admin/projects/${encodeURIComponent(row.announcement_code)}`}>{row.announcement_code}</Link><p className="mt-1 text-xs text-slate-500">{row.title} · 결제 #{row.payment_id}</p></td><td className="px-4 py-4">{row.client_name}<p className="mt-1 text-xs text-slate-500">{row.company_name || '미등록'}</p></td><td className="px-4 py-4">{row.expert_name}</td><td className="whitespace-nowrap px-4 py-4 font-medium">{formatAmount(row.expert_amount)}</td><td className="whitespace-nowrap px-4 py-4">{formatAmount(row.paid)}</td><td className="whitespace-nowrap px-4 py-4">{formatAmount(row.remaining)}</td><td className="whitespace-nowrap px-4 py-4"><span className={`rounded-full px-2 py-1 text-xs ${row.state === 'COMPLETED' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-800'}`}>{row.simulated ? `${queueLabels[row.state]} · 모의 정산` : queueLabels[row.state]}</span></td><td className="px-4 py-4"><Button asChild variant="outline" size="sm"><Link to={`/admin/settlements/${row.payment_id}`}>정산 상세<ArrowRight size={14} /></Link></Button></td></tr>)}
      </tbody></table></div>
      <div className="flex items-center justify-end gap-3"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>이전</Button><span className="text-sm text-slate-500">{page + 1} / {Math.max(1, Math.ceil(data.total / data.size))}페이지</span><Button size="sm" variant="outline" disabled={(page + 1) * data.size >= data.total} onClick={() => setPage(p => p + 1)}>다음</Button></div>
    </>}
  </div>;
}
