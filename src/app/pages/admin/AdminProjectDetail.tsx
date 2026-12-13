import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getAnnouncementDetail, updateAnnouncementStatus, type AdminAnnouncementDetail } from '../../../api/admin/clientApi';
import { downloadAnnouncementDetailExcel } from '../../../api/admin/excelApi';
import { AdminInfoTable } from '../../components/admin/AdminInfoTable';
import { Button } from '../../components/ui/button';
import { useAsyncData } from '../../hooks/useAsyncData';
import { adminAmount, adminDate, adminProgress, adminText } from '../../utils/adminDisplay';

const bidLabels: Record<string, string> = { SELECTED: '선정', PENDING: '대기', SUBMITTED: '입찰', REJECTED: '미선정', WITHDRAWN: '철회', CANCELLED: '취소' };
export function AdminProjectDetail() {
  const { id } = useParams();
  return <ProjectDetail key={id} code={id} />;
}
function ProjectDetail({ code }: { code?: string }) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const load = useCallback(async (): Promise<AdminAnnouncementDetail> => {
    if (!code) throw new Error('의뢰 코드가 없습니다.');
    const result = await getAnnouncementDetail(code);
    if (result.success !== true || result.data?.announcementCode !== code || !Array.isArray(result.data.bids)) throw new Error('의뢰 정보를 확인할 수 없습니다.');
    return result.data;
  }, [code]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  async function changeStatus(status: 'CLOSED' | 'CANCELLED') {
    if (!data || busy) return;
    setBusy(true); setActionError('');
    try {
      const result = await updateAnnouncementStatus(data.announcementCode, status);
      if (result.success !== true) throw new Error('상태 변경 결과를 확인하지 못했습니다.');
      reload();
    } catch { setActionError('상태를 변경하지 못했습니다. 현재 진행 단계와 권한을 확인해 주세요.'); }
    finally { setBusy(false); }
  }
  if (isLoading) return <p role="status" className="py-10">의뢰 정보를 불러오는 중입니다.</p>;
  if (error || !data) return <div role="alert"><p>{error?.message || '의뢰 정보를 확인할 수 없습니다.'}</p><Button onClick={reload}>다시 조회</Button></div>;
  const selected = data.bids.find(bid => bid.bidStatus === 'SELECTED');
  const prices = data.bids.filter(bid => bid.bidAmount != null && bid.bidAmount !== '').map(bid => Number(bid.bidAmount)).filter(Number.isFinite);
  const canCancel = data.status !== 'CANCELLED' && !selected && !['STEP_4_DIAGNOSIS_STARTED', 'STEP_5_SERVICE_PERFORMED', 'STEP_6_RECEIVED', 'STEP_5_ASSOCIATION_REVIEW', 'STEP_6_REPORT_SENT', 'STEP_7_COMPLETED'].includes(data.progressStep || '');
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div>
      <Link to="/admin/projects" className="text-sm text-blue-700 hover:underline">의뢰 목록으로</Link>
      <h1 className="mt-3 text-xl font-bold">{data.industry} · {data.purpose}</h1>
      <p className="mt-2 text-sm text-gray-600">{data.announcementCode} · {adminProgress(data.status, data.progressStep)}</p>
    </div><div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={busy} onClick={() => void downloadAnnouncementDetailExcel(data.announcementCode).catch(() => setActionError('엑셀 다운로드에 실패했습니다.'))}>Excel 다운로드</Button>
      {data.status === 'ACTIVE' && <Button disabled={busy} onClick={() => void changeStatus('CLOSED')}>입찰 마감</Button>}
      {canCancel && <Button variant="outline" disabled={busy} onClick={() => void changeStatus('CANCELLED')}>의뢰 취소</Button>}
    </div></header>
    {actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <AdminInfoTable title="의뢰 내용" rows={[
        ['의뢰 코드', data.announcementCode], ['등록일', adminDate(data.createdAt)], ['진단 업종', data.industry],
        ['진단 목적', data.purpose], ['필요 면허', data.requiredLicense], ['자본금', adminAmount(data.capital, '억원')],
        ['자산규모', adminAmount(data.capitalScale, '억원')], ['진행 상태', adminProgress(data.status, data.progressStep)],
      ]} />
      <AdminInfoTable title="기업·의뢰인 정보" rows={[
        ['기업명', data.companyName], ['사업자 유형', data.businessOwnerType], ['사업자등록번호', data.businessNumber],
        ['대표자명', data.clientName], ['연락처', data.clientContact], ['이메일', data.email], ['주소', data.address],
      ]} />
      {selected && <AdminInfoTable title="선정된 전문가" rows={[
        ['전문가명', selected.expertName], ['소속', selected.expertCompany], ['연락처', selected.expertContact],
        ['입찰 금액', adminAmount(selected.bidAmount)],
      ]} />}
      {prices.length > 0 && <AdminInfoTable title="입찰 통계" rows={[
        ['입찰 건수', data.bids.length], ['최저 입찰가', adminAmount(Math.min(...prices))],
        ['최고 입찰가', adminAmount(Math.max(...prices))], ['평균 입찰가', adminAmount(Math.round(prices.reduce((sum, amount) => sum + amount, 0) / prices.length))],
      ]} />}
    </div>
    <section className="space-y-3"><h2 className="text-sm font-semibold">입찰 내역 ({data.bids.length}건)</h2>
      <div className="overflow-x-auto rounded border"><table className="w-full text-left text-sm"><thead className="bg-gray-50"><tr>{['전문가', '소속', '연락처', '입찰 금액', '입찰일', '상태'].map(label => <th key={label} className="whitespace-nowrap px-3 py-2">{label}</th>)}</tr></thead><tbody>
        {!data.bids.length ? <tr><td colSpan={6} className="p-6 text-center text-gray-500">등록된 입찰이 없습니다.</td></tr> : data.bids.map(bid => <tr key={bid.bidId} className="border-t">
          {[adminText(bid.expertName), adminText(bid.expertCompany), adminText(bid.expertContact), adminAmount(bid.bidAmount), adminDate(bid.submittedAt), bidLabels[bid.bidStatus] || bid.bidStatus].map((value, index) => <td key={index} className="px-3 py-2">{value}</td>)}
        </tr>)}
      </tbody></table></div>
    </section>
  </div>;
}
