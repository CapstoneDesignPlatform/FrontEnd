import { authenticatedFetch } from "../../../api/authRefresh";
import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '../ui/button';
import { getStoredAccessToken } from '../../../api/authTokens';
import { shouldUseMockApi } from '../../../api/apiMode';
import { fetchExpertFile } from '../../../api/expertFileDownload';
import { ExpertDocumentOcr } from './ExpertDocumentOcr';
import type { ExpertVerificationStatusVM } from '../../../types/expertVerification';

function DocumentDownload({ fileId, label, filename }: { fileId?: number; label: string; filename?: string }) {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [downloadedFile, setDownloadedFile] = useState<{ name: string; size: number } | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const available = !shouldUseMockApi && Number.isSafeInteger(fileId) && (fileId ?? 0) > 0;
  async function openFile(preview = false) {
    if (!available || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    if (preview) setPreviewUrl('');
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const { blob, filename: originalName, mimeType } = await fetchExpertFile(fileId!, getStoredAccessToken(), controller.signal, import.meta.env.VITE_API_BASE_URL ?? '/api', (input, init) => {
        controller.signal.throwIfAborted();
        const headers = new Headers(init?.headers);
        const token = getStoredAccessToken();
        if (token) headers.set('Authorization', `Bearer ${token}`);
        return authenticatedFetch(String(input), { ...init, headers });
      });
      if (controller.signal.aborted) return;
      setDownloadedFile({ name: originalName, size: blob.size });
      if (preview) {
        if (mimeType !== 'PDF' || await blob.slice(0, 4).text() !== '%PDF') {
          throw new Error('열람할 수 있는 PDF를 확인하지 못했습니다. 다운로드를 이용해 주세요.');
        }
        if (!controller.signal.aborted) setPreviewUrl(URL.createObjectURL(blob.slice(0, blob.size, 'application/pdf')));
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = originalName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Give the browser time to consume the download before releasing its Blob URL.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      if (active.current === controller) setError(controller.signal.aborted
        ? '다운로드 응답이 지연되고 있습니다. 다시 시도해 주세요.'
        : reason instanceof Error ? reason.message : '다운로드하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      clearTimeout(timer);
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  }
  return <li className="rounded-lg border p-3 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0"><p className="text-sm font-medium">{label}</p>{(downloadedFile || filename) && <p className="text-xs text-gray-500 break-all">{downloadedFile?.name ?? filename}{downloadedFile && ` · ${new Intl.NumberFormat('ko-KR').format(downloadedFile.size)} B`}</p>}</div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={!available || busy} onClick={() => void openFile()} aria-label={`${label} 다운로드`}>
          <Download className="h-4 w-4 mr-2" />다운로드
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={!available || busy} onClick={() => void openFile(true)}>PDF 열람 준비</Button>
        {previewUrl && <Button asChild variant="ghost" size="sm"><a href={previewUrl} target="_blank" rel="noopener noreferrer">PDF 새 탭에서 열기</a></Button>}
      </div>
    </div>
    {busy && <p role="status" className="text-sm text-gray-500">파일을 불러오는 중…</p>}
    {!available && <p className="text-xs text-gray-500">{shouldUseMockApi ? '데모 서류는 다운로드할 수 없습니다.' : '다운로드할 파일 정보가 없습니다.'}</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {available && fileId !== undefined && <ExpertDocumentOcr key={fileId} fileId={fileId} />}
  </li>;
}

export function ExpertSubmittedDocuments({ verificationRequest }: { verificationRequest: ExpertVerificationStatusVM }) {
  const certificates = verificationRequest.certificates ?? [];
  const business = verificationRequest.businessLicense;
  return <section aria-label="본인 제출 서류" className="space-y-3">
    <h3 className="font-semibold text-gray-900">본인 제출 서류</h3>
    {!certificates.length && !business ? <p className="text-sm text-gray-500">등록된 서류가 없습니다.</p> : <ul className="space-y-2">
      {certificates.map((certificate, index) => <DocumentDownload key={`${certificate.fileId}-${index}`} fileId={certificate.fileId} label={`자격증 ${index + 1}${certificate.licenseType ? ` · ${certificate.licenseType}` : ''}`} filename={certificate.fileName} />)}
      {business && <DocumentDownload key={`business-${business.fileId}`} fileId={business.fileId} label="사업자등록증" filename={business.fileName} />}
    </ul>}
  </section>;
}
