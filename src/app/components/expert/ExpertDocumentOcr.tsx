import { useEffect, useRef, useState } from 'react';
import { describeFileRequestError, getExpertFileOcr, type ExpertFileOcrResult } from '../../../api/expertFileOcr';
import { Button } from '../ui/button';

const resultMessages: Record<ExpertFileOcrResult['status'], string> = {
  NOT_RUN: '아직 OCR을 실행하지 않았습니다.',
  RUNNING: '서버에서 OCR 처리 중입니다. 잠시 후 결과를 조회해 주세요.',
  SUCCEEDED: '문서에서 추출한 텍스트입니다.',
  EMPTY: '문서에서 텍스트를 찾지 못했습니다.',
  FAILED: 'OCR에 실패했습니다. 파일 확인 후 다시 시도해 주세요.',
};

export function ExpertDocumentOcr({ fileId }: { fileId: number }) {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExpertFileOcrResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  async function load(execute: boolean) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 60_000);
    setBusy(true);
    setResult(null);
    setError('');
    try {
      const next = await getExpertFileOcr(fileId, controller.signal, execute);
      if (!controller.signal.aborted) setResult(next);
    } catch (reason) {
      if (request.current !== controller) return;
      setError(controller.signal.aborted
        ? '응답 시간이 초과되었습니다. 결과 조회로 처리 상태를 확인해 주세요.'
        : describeFileRequestError(reason, 'OCR 상태를 확인하지 못했습니다. 결과를 다시 조회해 주세요.'));
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return <div className="space-y-2 border-t pt-2">
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void load(true)}>PDF OCR 실행</Button>
      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void load(false)}>OCR 결과 조회</Button>
      {result && <Button type="button" size="sm" variant="ghost" onClick={() => setResult(null)}>결과 닫기</Button>}
    </div>
    {busy && <p role="status" className="text-sm text-gray-500">OCR 요청 처리 중…</p>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {result && <>
      <p role="status" className="text-sm text-gray-600">
        {result.status === 'SUCCEEDED' && !result.text?.trim() ? resultMessages.EMPTY
          : result.status === 'FAILED' && result.errorCode === 'OCR_TIMEOUT' ? '서버의 OCR 처리 시간이 초과되었습니다.'
          : resultMessages[result.status]}
      </p>
      {result.status === 'SUCCEEDED' && result.text?.trim() && (
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-gray-50 p-3 text-sm">{result.text}</pre>
      )}
    </>}
  </div>;
}
