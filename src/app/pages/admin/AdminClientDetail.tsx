import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getClientDetail, getAnnouncementsByClient, type AdminAnnouncementSummary } from '../../../api/admin/clientApi';
import { downloadClientDetailExcel } from '../../../api/admin/excelApi';
import { AdminInfoTable } from '../../components/admin/AdminInfoTable';
import { Button } from '../../components/ui/button';
import { useAsyncData } from '../../hooks/useAsyncData';
import { adminDate, adminProgress, adminText } from '../../utils/adminDisplay';
interface ClientDetail {
  userId: number; name: string | null; email: string | null; phone: string | null;
  companyName: string | null; businessNumber: string | null; contact: string | null;
  address: string | null; website: string | null; description: string | null; createdAt: string | null;
}
export function AdminClientDetail() {
  const { id } = useParams();
  return <ClientScreen key={id} id={id} />;
}
function ClientScreen({ id }: { id?: string }) {
  const [exportError, setExportError] = useState('');
  const userId = Number(id);
  const load = useCallback(async (): Promise<ClientDetail> => {
    if (!id || !/^\d+$/.test(id) || !Number.isSafeInteger(userId) || userId <= 0) throw new Error('유효하지 않은 의뢰인 ID입니다.');
    const response = await getClientDetail(userId);
    if (response.success !== true || response.data?.userId !== userId) throw new Error('의뢰인 정보를 확인할 수 없습니다.');
    return response.data;
  }, [id, userId]);
  const loadProjects = useCallback(async (): Promise<AdminAnnouncementSummary[]> => {
    if (!id || !/^\d+$/.test(id) || !Number.isSafeInteger(userId) || userId <= 0) throw new Error('유효하지 않은 의뢰인 ID입니다.');
    const response = await getAnnouncementsByClient(userId);
    if (response.success !== true || !Array.isArray(response.data)) throw new Error('의뢰 목록을 확인할 수 없습니다.');
    return response.data;
  }, [id, userId]);
  const { data, error, isLoading, reload } = useAsyncData(load);
  const projects = useAsyncData(loadProjects);
  if (isLoading) return <p role="status" className="py-10">의뢰인 정보를 불러오는 중입니다.</p>;
  if (error || !data) return <div role="alert"><p>{error?.message || '의뢰인 정보를 확인할 수 없습니다.'}</p><Button onClick={reload}>다시 조회</Button></div>;
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><Link to="/admin/clients" className="text-sm text-blue-700 hover:underline">의뢰인 목록으로</Link><h1 className="mt-3 text-xl font-bold">{adminText(data.name)} · 의뢰인 정보</h1></div>
      <Button variant="outline" onClick={() => { setExportError(''); void downloadClientDetailExcel(userId).catch(() => setExportError('엑셀 다운로드에 실패했습니다.')); }}>Excel 다운로드</Button>
    </header>
    {exportError && <p role="alert" className="text-sm text-red-700">{exportError}</p>}
    <AdminInfoTable title="기본 정보" rows={[
      ['사용자 ID', data.userId], ['이름', data.name], ['휴대전화', data.phone], ['이메일', data.email],
      ['업체명', data.companyName], ['사업자등록번호', data.businessNumber], ['업체 연락처', data.contact],
      ['주소', data.address], ['가입일', adminDate(data.createdAt)],
      ...(data.website ? [['홈페이지', data.website] as [string, unknown]] : []),
      ...(data.description ? [['업체 소개', data.description] as [string, unknown]] : []),
    ]} />
    <section className="space-y-3"><h2 className="text-sm font-semibold">의뢰 목록</h2>
      {projects.isLoading ? <p role="status">의뢰 목록을 불러오는 중입니다.</p> : projects.error ? <div role="alert"><p>의뢰 목록을 불러오지 못했습니다.</p><Button onClick={projects.reload}>다시 조회</Button></div> : <div className="overflow-x-auto rounded border"><table className="w-full text-left text-sm"><thead className="bg-gray-50"><tr>{['의뢰코드', '의뢰명', '진행 상태', '등록일'].map(label => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead><tbody>
        {!projects.data?.length ? <tr><td colSpan={4} className="p-6 text-center text-gray-500">등록된 의뢰가 없습니다.</td></tr> : projects.data.map(project => <tr key={project.id} className="border-t"><td className="px-3 py-2"><Link className="text-blue-700 hover:underline" to={`/admin/projects/${encodeURIComponent(project.announcementCode)}`}>{project.announcementCode}</Link></td><td className="px-3 py-2">{project.industry} · {project.purpose}</td><td className="px-3 py-2">{adminProgress(project.status, project.progressStep)}</td><td className="px-3 py-2">{adminDate(project.createdAt)}</td></tr>)}
      </tbody></table></div>}
    </section>
  </div>;
}
