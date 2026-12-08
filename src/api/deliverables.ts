import { authenticatedFetch } from "./authRefresh";
import { ApiClient, ApiError, apiClient } from './apiClient';
import { getStoredAccessToken } from './authTokens';
import { readGuestSession } from './guestLookup';

export type Viewer = 'expert' | 'member' | 'guest';
export const categories = {
  FINAL_REPORT: '최종 보고서', ASSOCIATION_SUBMISSION: '협회 제출 서류',
  ASSOCIATION_RESULT: '협회 결과 서류', SUPPORTING_DOCUMENT: '증빙 자료', OTHER: '기타',
};
export const reviewLabels = {
  DRAFT: '초안', PENDING_REVIEW: '검토 대기', REVISION_REQUESTED: '수정 요청',
  ACCEPTED: '수령 완료', SUPERSEDED: '교체됨', WITHDRAWN: '철회됨',
};
export interface Revision {
  id: number;
  message: string;
  status: 'OPEN' | 'RESUBMITTED' | 'RESOLVED';
  requested_at: string;
}
export interface Deliverable {
  id: number;
  original_name: string;
  size: number;
  document_type: keyof typeof categories;
  review_status: keyof typeof reviewLabels;
  revision_no: number;
  latest_revision_request: Revision | null;
}
const guest = new ApiClient({ getAccessToken: () => undefined });
export function deliverablesApi(code: string, viewer: Viewer) {
  const prefix = { expert: '/expert/job-posts', member: '/announcements', guest: '/announcements/guest' }[viewer];
  const base = prefix + '/' + encodeURIComponent(code);
  const path = base + '/deliverables';
  const client = viewer === 'guest' ? guest : apiClient;
  function headers(): Record<string, string> {
    if (viewer !== 'guest') return {};
    const token = readGuestSession()?.phoneToken;
    if (!token) throw new Error('휴대폰 인증을 다시 진행해 주세요.');
    return { 'X-Phone-Token': token };
  }
  return {
    list: () => client.get<Deliverable[]>(path, { headers: headers() }),
    upload: (body: FormData, types: string[]) => {
      const query = new URLSearchParams();
      types.forEach(type => query.append('types', type));
      return client.post(path + '?' + query, { body });
    },
    replace: (id: number, body: FormData) => client.request(path + '/' + id, { method: 'PUT', body }),
    withdraw: (id: number) => client.request(path + '/' + id, { method: 'DELETE' }),
    complete: (completionNote: string) => client.patch(base + '/service-completion', { body: { completionNote } }),
    reject: (id: number, message: string) => client.patch(path + '/' + id + '/rejection', { headers: headers(), body: { message } }),
    history: (id: number) => client.get<Revision[]>(path + '/' + id + '/revision-requests'),
    receive: () => client.patch(base + '/service-receipt', { headers: headers() }),
    async download(file: Deliverable) {
      const auth = headers();
      const token = getStoredAccessToken();
      if (viewer !== 'guest' && token) auth.Authorization = 'Bearer ' + token;
      const root = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '');
      const response = await authenticatedFetch(root + path + '/' + file.id + '/download', { headers: auth, credentials: 'include', redirect: 'error' }, viewer !== 'guest');
      if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => null));
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.original_name;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  };
}
