import { apiClient, ApiError } from './apiClient';

const statuses = ['NOT_RUN', 'RUNNING', 'SUCCEEDED', 'EMPTY', 'FAILED'] as const;
export type ExpertFileOcrResult = {
  status: typeof statuses[number];
  revision: number;
  errorCode?: string | null;
  text?: string | null;
};

const running = new Set<number>();

export async function getExpertFileOcr(fileId: number, signal: AbortSignal, execute = false) {
  if (!Number.isSafeInteger(fileId) || fileId <= 0) throw new Error('유효한 파일 ID가 없습니다.');
  if (running.has(fileId)) throw new Error('이 파일의 OCR 요청이 진행 중입니다.');
  running.add(fileId);
  const path = `/files/${fileId}`;
  const options = { signal, cache: 'no-store' as const, redirect: 'error' as const };
  try {
    const metadata = await apiClient.get<{ file: { id: number; mime_type: string } }>(`${path}/download-url`, options);
    if (metadata?.file?.id !== fileId || metadata.file.mime_type !== 'PDF') {
      throw new Error('OCR은 서버에 저장된 PDF 파일에서 사용할 수 있습니다.');
    }
    if (execute) {
      try {
        await apiClient.post<void>(`${path}/ocr`, options);
      } catch (error) {
        // The server persists these outcomes before returning. Read the current revision.
        if (!(error instanceof ApiError) || ![409, 422, 502, 504].includes(error.status)) throw error;
        const result = await readResult(path, options);
        if (error.status === 422 && result.status !== 'EMPTY') throw error;
        if ((error.status === 502 || error.status === 504) && result.status !== 'FAILED') throw error;
        return result;
      }
    }
    return await readResult(path, options);
  } finally {
    running.delete(fileId);
  }
}

async function readResult(path: string, options: { signal: AbortSignal; cache: 'no-store'; redirect: 'error' }) {
  const result = await apiClient.get<ExpertFileOcrResult>(`${path}/ocr`, options);
  if (!result || !statuses.includes(result.status) || !Number.isSafeInteger(result.revision) || result.revision < 0
    || (result.text != null && typeof result.text !== 'string')) {
    throw new Error('OCR 결과 형식을 확인할 수 없습니다.');
  }
  return result;
}

export function describeFileRequestError(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401: return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
      case 403: return '이 파일을 이용할 권한이 없습니다.';
      case 404: return '파일을 찾을 수 없습니다. 최신 서류 목록을 확인해 주세요.';
      case 409: return '파일 상태가 변경되었거나 처리가 진행 중입니다. 최신 상태를 확인해 주세요.';
      default: return fallback;
    }
  }
  return error instanceof Error && !(error instanceof TypeError) ? error.message : fallback;
}
