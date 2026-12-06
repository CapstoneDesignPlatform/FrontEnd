import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../../../api/apiClient';
import { getPublicExpert, type ExpertCertificateType, type PublicExpertDetail } from '../../../api/publicExperts';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';

export function Certificates({ values }: { values: ExpertCertificateType[] }) {
  return values.length ? <div className="flex flex-wrap gap-2">{values.map(value => <Badge key={value.code} variant="secondary">{value.name}</Badge>)}</div> : <span className="text-gray-500">등록된 자격 정보 없음</span>;
}

export function ExpertDetailDialog({ id, onClose, hideContact = false }: { id: number; onClose: () => void; hideContact?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<PublicExpertDetail | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setDetail(null);
    getPublicExpert(id, controller.signal).then(value => {
      if (!controller.signal.aborted) setDetail(value);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof ApiError && reason.status === 404
        ? '더 이상 공개되지 않거나 찾을 수 없는 전문가입니다.' : '전문가 정보를 불러오지 못했습니다. 다시 시도해 주세요.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, retry]);

  return <dialog ref={dialog} onCancel={onClose} aria-labelledby="expert-detail-title"
    className="m-auto w-[calc(100%-2rem)] max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border-0 bg-white p-6 shadow-xl backdrop:bg-black/50">
    <div className="flex items-center justify-between gap-4 mb-6">
      <h2 id="expert-detail-title" className="text-xl font-bold">전문가 상세</h2>
      <Button variant="ghost" size="icon" onClick={onClose} aria-label="전문가 상세 닫기"><X className="h-5 w-5" /></Button>
    </div>
    {loading && <p role="status">전문가 정보를 불러오는 중입니다.</p>}
    {error && <div role="alert" className="space-y-3"><p>{error}</p><Button variant="outline" onClick={() => setRetry(value => value + 1)}>다시 시도</Button></div>}
    {detail && <div className="space-y-6">
      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-3 text-sm break-words">
        <dt className="text-gray-500">업체명</dt><dd>{detail.company_name || '미등록'}</dd>
        <dt className="text-gray-500">전문가명</dt><dd>{detail.name || '미등록'}</dd>
        <dt className="text-gray-500">대표자명</dt><dd>{detail.representative_name || '미등록'}</dd>
        {!hideContact && <><dt className="text-gray-500">연락처</dt><dd>{detail.phone || '미등록'}</dd></>}
      </dl>
      <section><h3 className="font-semibold mb-2">보유 자격</h3><Certificates values={detail.certificate_types} /></section>
      <section><h3 className="font-semibold mb-2">전문가 소개</h3><p className="whitespace-pre-wrap break-words text-gray-600">{detail.portfolio_description || '등록된 소개가 없습니다.'}</p></section>
    </div>}
  </dialog>;
}
