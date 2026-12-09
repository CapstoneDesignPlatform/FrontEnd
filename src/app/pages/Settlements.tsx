import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSettlements, settlementBalanceLabel } from '../../api/settlements';
import { formatAmount } from '../../api/clientAnnouncementsModel';
import { useAsyncData } from '../hooks/useAsyncData';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { ExpertSettlementDashboard } from './expert/ExpertSettlementDashboard';

export function ExpertSettlements() { return <ExpertSettlementDashboard />; }
export function AdminSettlements() { return <Settlements viewer="admin" />; }

function Settlements({ viewer }: { viewer: 'expert' | 'admin' }) {
  const [page, setPage] = useState(0);
  const load = useCallback(() => getSettlements(viewer, page), [viewer, page]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  return <div className="space-y-6 py-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold">{viewer === 'expert' ? '내 정산 내역' : '전문가 정산 관리'}</h1><p className="mt-2 text-sm text-slate-600">의뢰인의 최종 결과물 수령이 확정된 결제의 정산 금액과 지급 상태입니다.</p></div><div className="flex gap-2"><Button variant="outline" disabled={isLoading} onClick={reload}>새로고침</Button><Button variant="outline" asChild><Link to={viewer === 'expert' ? '/expert/dashboard' : '/admin/projects'}>돌아가기</Link></Button></div></div>
    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><p className="font-medium">지급 서비스 연결 전까지 송금은 보류됩니다.</p><p>결제 금액의 10%는 진단매치 수수료, 90%는 전문가 정산 금액입니다. 현재 테스트 결제 건은 실제 출금·송금이 발생하지 않습니다.</p></div>
    {isLoading && <p role="status">정산 내역을 불러오는 중입니다.</p>}
    {error && <div role="alert" className="space-y-3 rounded-xl border border-red-200 p-4"><p className="text-sm text-red-700">정산 내역을 불러오지 못했습니다. 로그인 상태를 확인하고 다시 조회해 주세요.</p><Button variant="outline" onClick={reload}>다시 조회</Button></div>}
    {!isLoading && !error && data && <Card><CardHeader><CardTitle>정산 목록</CardTitle></CardHeader><CardContent>
      {!data.length ? <p className="py-8 text-center text-sm text-slate-500">등록된 정산 내역이 없습니다. 결제 후 결과물 수령을 확정하면 정산 대상이 등록됩니다.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><caption className="sr-only">결제별 전문가 정산 및 지급 내역</caption><thead><tr className="border-b text-slate-500">{['결제번호', '결제 금액', '진단매치 수수료', '전문가 정산 금액', '지급 완료', '지급 대기 금액', '상태'].map(h => <th key={h} scope="col" className="whitespace-nowrap px-3 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{data.map(row => <tr key={row.payment_id} className="border-b last:border-0"><th scope="row" className="px-3 py-4 font-medium">#{row.payment_id}</th><td className="px-3 py-4">{formatAmount(row.gross)}</td><td className="px-3 py-4">{formatAmount(row.platform_amount)}</td><td className="px-3 py-4 font-medium">{formatAmount(row.expert_amount)}</td><td className="px-3 py-4">{formatAmount(row.paid)}</td><td className="px-3 py-4">{formatAmount(row.estimated_available + row.reserved)}</td><td className="whitespace-nowrap px-3 py-4"><span className={`rounded-full px-2 py-1 text-xs font-medium ${settlementBalanceLabel(row) === '지급 완료' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-800'}`}>{settlementBalanceLabel(row)}</span></td></tr>)}</tbody></table></div>}
      <div className="mt-5 flex items-center justify-end gap-3"><Button variant="outline" size="sm" disabled={isLoading || page === 0} onClick={() => setPage(p => p - 1)}>이전</Button><span className="text-sm text-slate-500">{page + 1}페이지</span><Button variant="outline" size="sm" disabled={isLoading || data.length < 20} onClick={() => setPage(p => p + 1)}>다음</Button></div>
    </CardContent></Card>}
  </div>;
}
