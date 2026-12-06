import { ApiClient, apiClient } from "./apiClient";
export { canStartDiagnosis } from "./diagnosisStartRules";

const guestClient = new ApiClient({ getAccessToken: () => undefined });
export async function startMemberDiagnosis(code: string) {
  await apiClient.patch<void>(`/announcements/${encodeURIComponent(code)}/test/start-diagnosis`);
}
export async function startGuestDiagnosis(code: string, token: string) {
  await guestClient.patch<void>(`/announcements/guest/${encodeURIComponent(code)}/test/start-diagnosis`, {
    headers: { "X-Phone-Token": token },
  });
}
