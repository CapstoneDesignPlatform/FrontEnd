import { ApiClient } from "./apiClient";

// 가입 인증은 로그인 세션과 독립적으로 요청한다.
const client = new ApiClient({ getAccessToken: () => undefined });
export async function sendSignupPhoneCode(phone: string) {
  await client.post<void>("/auth/phone/send", { body: { phone, purpose: "CREATE" } });
}
export async function verifySignupPhoneCode(phone: string, code: string) {
  const data = await client.post<{ phoneToken: string; expiresIn: number }>("/auth/phone/verify", { body: { phone, code } });
  if (!data || typeof data.phoneToken !== "string" || !data.phoneToken || !Number.isFinite(data.expiresIn) || data.expiresIn <= 0) {
    throw new Error("인증 응답을 확인할 수 없습니다. 다시 시도해 주세요.");
  }
  return data;
}
