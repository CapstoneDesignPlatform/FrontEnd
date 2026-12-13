import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminPaymentStatus, getAdminPayments } from '../../../api/admin/paymentManagement';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { useAsyncData } from '../../hooks/useAsyncData';
import { adminDate, adminText } from '../../utils/adminDisplay';
export function AdminFeeStats() {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [status, setStatus] = useState('PAID');
  const [query, setQuery] = useState({ from: '', to: '', status: 'PAID' }); const [page, setPage] = useState(0);
  const load = useCallback(() => getAdminPayments(page, query.from, query.to, query.status), [page, query]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  return <div className="space-y-4"><h1 className="text-xl font-bold">결제·수수료 내역</h1>
    <form className="flex flex-wrap items-end gap-3 rounded border bg-white p-4" onSubmit={event => { event.preventDefault(); setPage(0); setQuery({ from, to, status }); }}>
      <label className="space-y-1 text-xs">결제일 시작<Input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label className="space-y-1 text-xs">결제일 종료<Input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      <label className="space-y-1 text-xs">결제 상태<select className="block h-9 rounded border px-2" value={status} onChange={e => setStatus(e.target.value)}><option value="">전체</option>{Object.entries(adminPaymentStatus).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <Button type="submit" disabled={isLoading}>조회</Button>
    </form>
    {isLoading && <p role="status">결제 내역을 불러오는 중입니다.</p>}
    {error && <div role="alert"><p>{error.message}</p><Button variant="outline" onClick={reload}>다시 조회</Button></div>}
    {data && !isLoading && !error && <><p className="text-sm text-gray-600">전체 {data.total}건 · {page + 1} / {Math.max(1, data.totalPages)}페이지</p>
      <div className="overflow-x-auto rounded border"><table className="w-full whitespace-nowrap text-left text-sm"><thead className="bg-gray-50"><tr>{['결제 ID', '의뢰 코드', '의뢰인', '전문가', '결제 금액', '수수료 산정액', '전문가 정산액', '결제일', '상태', '상세'].map(label => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead><tbody>
        {!data.content.length ? <tr><td colSpan={10} className="p-8 text-center text-gray-500">조회 조건에 맞는 결제가 없습니다.</td></tr> : data.content.map(row => <tr key={row.payment_id} className="border-t">
          <td className="px-3 py-2">{row.payment_id}</td><td className="px-3 py-2">{adminText(row.announcement_code)}</td><td className="px-3 py-2">{adminText(row.client?.name)}</td><td className="px-3 py-2">{adminText(row.expert?.name)}</td>
          {[row.amount, row.platform_fee_amount, row.expert_settlement_amount].map((value, index) => <td key={index} className="px-3 py-2">{value == null ? '산정액 미등록' : `${value.toLocaleString('ko-KR')} ${row.currency}`}</td>)}
          <td className="px-3 py-2">{row.paid_at ? adminDate(row.paid_at) : '결제일 미기록'}</td><td className="px-3 py-2">{adminPaymentStatus[row.payment_status] || row.payment_status}</td>
          <td className="px-3 py-2"><Link className="text-blue-700 hover:underline" to={`/admin/fees/${row.payment_id}`}>상세 보기</Link></td>
        </tr>)}
      </tbody></table></div>
      <div className="flex justify-end gap-3"><Button variant="outline" disabled={page <= 0} onClick={() => setPage(p => p - 1)}>이전</Button><Button variant="outline" disabled={page + 1 >= data.totalPages} onClick={() => setPage(p => p + 1)}>다음</Button></div>
    </>}
  </div>;
}
