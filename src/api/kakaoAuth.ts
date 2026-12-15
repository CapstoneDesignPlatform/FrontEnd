import axios from "axios";
import Cookies from "js-cookie";

import {
  checkKakaoCallback,
  createKakaoAuthorization,
  parsePendingKakaoLogin,
  type PendingKakaoLogin,
} from "../app/utils/kakaoOAuth";
import { clearAuthTokens, getAuthSessionId, persistAuthTokens } from "./authTokens";
import { userInstance } from "./instance";

const PENDING_LOGIN_KEY = "jindanmatch.kakaoLogin.pending";
let pendingSignupToken: string | null = null;
let pendingSignupExpiresAt = 0;

export type KakaoUserRole = "client" | "expert";

export interface KakaoSession {
  type: KakaoUserRole;
  name: string;
}

export type KakaoLoginOutcome =
  | { status: "logged-in"; session: KakaoSession; next: string | null }
  | { status: "signup-required" }
  | { status: "cancelled" }
  | { status: "failed"; message: string };

export interface KakaoSignupInput {
  userType: "CLIENT" | "EXPERT";
  name: string;
  email: string;
  /** 숫자만 10~11자리. */
  phone: string;
  /** 전문가일 때만 필수. */
  businessName?: string;
  phoneToken?: string;
}

/** 서버가 거절한 요청. status는 HTTP 상태, 응답을 받지 못했으면 0이다. */
export class KakaoAuthError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function toKakaoAuthError(error: unknown, fallback: string) {
  if (error instanceof KakaoAuthError) return error;
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    return new KakaoAuthError(
      typeof message === "string" && message
        ? message
        : error.response
          ? fallback
          : "서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.",
      error.response?.status ?? 0,
      error.response?.data?.code,
    );
  }
  return new KakaoAuthError(fallback);
}

/** 카카오 콘솔과 백엔드에 등록된 주소와 한 글자도 다르면 안 된다. */
function kakaoRedirectUri() {
  return import.meta.env.VITE_KAKAO_REDIRECT_URI || `${window.location.origin}/oauth/callback/kakao`;
}

/** 카카오 로그인 화면으로 보낸다. 돌아왔을 때 쓸 값은 이 탭의 sessionStorage에만 둔다. */
export async function startKakaoLogin(next: string | null) {
  const clientId = import.meta.env.VITE_KAKAO_CLIENT_ID;
  if (!clientId) {
    throw new KakaoAuthError("카카오 로그인 설정이 없습니다. .env 파일의 VITE_KAKAO_CLIENT_ID를 확인해 주세요.");
  }

  const { url, pending } = await createKakaoAuthorization({ clientId, redirectUri: kakaoRedirectUri(), next });
  window.sessionStorage.setItem(PENDING_LOGIN_KEY, JSON.stringify(pending));
  window.location.assign(url);
}

/** 저장해 둔 값을 꺼내면서 지운다. state, nonce, code_verifier는 한 번만 쓴다. */
function takePendingLogin(): PendingKakaoLogin | null {
  const raw = window.sessionStorage.getItem(PENDING_LOGIN_KEY);
  window.sessionStorage.removeItem(PENDING_LOGIN_KEY);
  if (!raw) return null;
  try {
    return parsePendingKakaoLogin(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** 받은 토큰으로 로그인 상태를 만든다. 이메일 로그인과 같은 방식으로 저장한다. */
async function establishSession(
  data: Record<string, unknown>,
  fallbackName: string,
): Promise<KakaoSession> {
  const role = data.role;
  if (typeof data.accessToken !== "string" || !data.accessToken || (role !== "CLIENT" && role !== "EXPERT")) {
    throw new KakaoAuthError(
      role === "ADMIN" ? "관리자 계정은 관리자 로그인 화면을 이용해 주세요." : "로그인 응답을 확인할 수 없습니다.",
    );
  }

  clearAuthTokens();
  persistAuthTokens(data);
  const sessionId = getAuthSessionId();
  Cookies.set("USER_ROLE", role, { expires: 1 });
  if (data.clientInfoId) Cookies.set("CLIENT_INFO_ID", String(data.clientInfoId), { expires: 1 });

  let name = fallbackName;
  try {
    const myInfo = await userInstance.get("/users/myInfo");
    if (myInfo.data?.success && typeof myInfo.data.data?.name === "string") name = myInfo.data.data.name;
  } catch {
    // 이름 조회에 실패해도 로그인은 유지한다.
  }
  if (getAuthSessionId() !== sessionId) {
    throw new KakaoAuthError("다른 화면에서 로그인 상태가 변경되었습니다. 다시 시도해 주세요.");
  }
  return { type: role === "CLIENT" ? "client" : "expert", name };
}

async function resolveCallback(query: {
  code: string | null;
  state: string | null;
  error: string | null;
}): Promise<KakaoLoginOutcome> {
  const checked = checkKakaoCallback(query, takePendingLogin());
  if (!checked.ok) {
    return checked.reason === "cancelled"
      ? { status: "cancelled" }
      : { status: "failed", message: "로그인 요청을 확인할 수 없습니다. 카카오 로그인을 다시 시도해 주세요." };
  }

  try {
    const response = await userInstance.post("auth/kakao/login", {
      code: checked.code,
      codeVerifier: checked.pending.codeVerifier,
      nonce: checked.pending.nonce,
    });
    const data = response.data?.data;
    if (!response.data?.success || typeof data !== "object" || data === null) {
      throw new KakaoAuthError("로그인 응답을 확인할 수 없습니다.");
    }

    if (data.registered === false && typeof data.signupToken === "string" && data.signupToken) {
      pendingSignupToken = data.signupToken;
      pendingSignupExpiresAt = Date.now() + 600_000;
      return { status: "signup-required" };
    }
    return {
      status: "logged-in",
      session: await establishSession(data, "회원"),
      next: checked.pending.next,
    };
  } catch (error) {
    return { status: "failed", message: toKakaoAuthError(error, "카카오 로그인에 실패했습니다. 다시 시도해 주세요.").message };
  }
}

// 인가 코드는 한 번만 쓸 수 있다. 콜백 화면이 두 번 실행돼도(개발 모드의 StrictMode) 요청은 한 번만 보낸다.
const callbackRuns = new Map<string, Promise<KakaoLoginOutcome>>();

/** 카카오에서 돌아온 주소를 처리한다. 같은 주소로 여러 번 불러도 같은 결과를 돌려준다. */
export function completeKakaoLogin(query: {
  code: string | null;
  state: string | null;
  error: string | null;
}): Promise<KakaoLoginOutcome> {
  const key = JSON.stringify([query.code, query.state, query.error]);
  let run = callbackRuns.get(key);
  if (!run) {
    run = resolveCallback(query);
    callbackRuns.set(key, run);
  }
  return run;
}

/** 신규 회원일 때 받은 가입 대기 토큰. 10분 동안만 유효하다. */
export function readKakaoSignupToken() {
  return Date.now() < pendingSignupExpiresAt ? pendingSignupToken : null;
}

export function clearKakaoSignupToken() {
  pendingSignupToken = null;
  pendingSignupExpiresAt = 0;
}

/** 카카오 계정으로 가입한다. 가입과 동시에 로그인 상태가 된다. */
export async function signupWithKakao(input: KakaoSignupInput): Promise<KakaoSession> {
  const signupToken = readKakaoSignupToken();
  if (!signupToken) throw new KakaoAuthError("가입 정보가 만료되었습니다. 카카오 로그인부터 다시 진행해 주세요.", 401, "KAKAO_SIGNUP_TOKEN_INVALID");

  try {
    const response = await userInstance.post("auth/kakao/signup", { signupToken, ...input });
    const data = response.data?.data;
    if (!response.data?.success || typeof data !== "object" || data === null) {
      throw new KakaoAuthError("회원가입 응답을 확인할 수 없습니다.");
    }
    try {
      const session = await establishSession(data, input.name);
      clearKakaoSignupToken();
      return session;
    } catch (error) {
      if (input.userType !== "CLIENT") throw error;
      clearKakaoSignupToken();
      throw new KakaoAuthError("회원가입은 완료되었습니다. 카카오로 다시 로그인하여 의뢰 작성을 이어가 주세요.", 0, "KAKAO_SIGNUP_SESSION_FAILED");
    }
  } catch (error) {
    throw toKakaoAuthError(error, "회원가입에 실패했습니다.");
  }
}
