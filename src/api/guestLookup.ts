import {
  formatGuestContact,
  isSessionValid,
  parseGuestSession,
  type GuestSession,
} from "../app/utils/phoneVerification";
import { guestLookupMockApi } from "../mocks/guestLookup";
import type { GuestLookupApi } from "../types/guestLookup";
import { ApiClient, ApiError } from "./apiClient";
import { shouldUseMockApi } from "./apiMode";
import { parseAnnouncementDetail } from "./clientAnnouncementsModel";
import { GuestApiError } from "./guestApiError";
import { mapGuestAnnouncements } from "./guestLookupMappers";
import { buildGuestClientInfoRequest } from "./guestClientPayload";

export { GuestApiError };

function toGuestApiError(error: unknown): GuestApiError {
  if (error instanceof GuestApiError) return error;
  if (error instanceof ApiError) return new GuestApiError(error.status, error.message);
  // 응답 형식이 달라 해석하지 못한 경우는 그 안내를 그대로 보여준다.
  if (error instanceof Error && !(error instanceof TypeError)) return new GuestApiError(0, error.message);
  return new GuestApiError(0, "서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.");
}

async function call<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    throw toGuestApiError(error);
  }
}

const apiClient = new ApiClient({ getAccessToken: () => undefined });

const phoneTokenHeader = (phoneToken: string) => ({ "X-Phone-Token": phoneToken });

const guestLookupHttpApi: GuestLookupApi = {
  sendCode(phone, purpose) {
    return call(async () => {
      await apiClient.post<unknown>("/auth/phone/send", { body: { phone, purpose } });
      return {};
    });
  },

  verifyCode(phone, code) {
    return call(async () => {
      const data = await apiClient.post<unknown>("/auth/phone/verify", { body: { phone, code } });
      const { phoneToken, expiresIn } = (data ?? {}) as Record<string, unknown>;
      if (typeof phoneToken !== "string" || !phoneToken || typeof expiresIn !== "number" || !(expiresIn > 0)) {
        throw new GuestApiError(0, "인증 응답을 확인할 수 없습니다. 다시 시도해 주세요.");
      }
      return { phoneToken, expiresIn };
    });
  },

  getAnnouncements(phoneToken) {
    return call(async () =>
      mapGuestAnnouncements(await apiClient.get<unknown>("/announcements/guest", { headers: phoneTokenHeader(phoneToken) })),
    );
  },

  getAnnouncement(phoneToken, code) {
    return call(async () =>
      parseAnnouncementDetail(
        await apiClient.get<unknown>(`/announcements/${encodeURIComponent(code)}`, { headers: phoneTokenHeader(phoneToken) }),
        code,
      ),
    );
  },
};

/** 예시 모드에서는 브라우저 안의 가짜 서버를, 그 외에는 실제 서버를 부른다. */
export const guestLookupApi: GuestLookupApi = shouldUseMockApi ? guestLookupMockApi : guestLookupHttpApi;

// 인증 토큰은 이 탭에만 둔다(sessionStorage). 30분 뒤 만료되고 탭을 닫으면 사라진다.
const sessionKey = "jindanmatch.guestPhoneSession.v1";

export function readGuestSession(): GuestSession | null {
  try {
    const session = parseGuestSession(JSON.parse(window.sessionStorage.getItem(sessionKey) ?? "null"));
    if (isSessionValid(session, Date.now())) return session;
  } catch {
    // 읽을 수 없는 값은 없는 것으로 본다.
  }
  window.sessionStorage.removeItem(sessionKey);
  return null;
}

export function saveGuestSession(session: GuestSession) {
  window.sessionStorage.setItem(sessionKey, JSON.stringify(session));
}

export function clearGuestSession() {
  window.sessionStorage.removeItem(sessionKey);
}

export interface GuestClientInfo {
  representativeName: string;
  contact: string;
  email: string;
  companyName: string;
  businessNumber: string;
  address: string;
  /** Frontend-only detail field; merged into address before sending to the API. */
  addressDetail?: string;
  website: string;
  description: string;
}

export const guestAnnouncementActions = {
  create(token: string, clientInfo: GuestClientInfo, announcement: import("../app/pages/client/createProject/announcementPayload").AnnouncementCreatePayload) {
    return call(() => apiClient.post<{ announcement_code: string; warning?: string }>("/announcements/guest", {
      headers: phoneTokenHeader(token), body: { clientInfo: buildGuestClientInfoRequest(clientInfo, formatGuestContact(clientInfo.contact)), announcement },
    }));
  },
  updateClientInfo(token: string, code: string, body: GuestClientInfo) {
    return call(() => apiClient.request<unknown>(`/announcements/guest/${encodeURIComponent(code)}/client-info`, {
      method: "PUT", headers: phoneTokenHeader(token),
      body: buildGuestClientInfoRequest(body, formatGuestContact(body.contact)),
    }));
  },
  close(token: string, code: string) {
    return call(() => apiClient.patch<void>(`/announcements/guest/${encodeURIComponent(code)}/close`, {
      headers: phoneTokenHeader(token),
    }));
  },
  select(token: string, code: string, bidId: number, finalAmount: number) {
    return call(() => apiClient.patch<unknown>(`/announcements/guest/${encodeURIComponent(code)}/bids/${bidId}/select`, {
      headers: phoneTokenHeader(token), body: { final_amount: finalAmount },
    }));
  },
  cancelSelection(token: string, code: string, bidId: number, selectionRound: number, reason: string) {
    return call(() => apiClient.patch<unknown>(`/announcements/guest/${encodeURIComponent(code)}/bids/${bidId}/cancel-selection`, {
      headers: phoneTokenHeader(token), body: { selection_round: selectionRound, reason },
    }));
  },
};
