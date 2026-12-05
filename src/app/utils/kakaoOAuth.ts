export const KAKAO_AUTHORIZE_URL = "https://kauth.kakao.com/oauth/authorize";

/** 카카오로 보내기 전에 만들어 두고, 돌아왔을 때 꺼내 쓰는 값. */
export interface PendingKakaoLogin {
  /** 돌아온 주소의 state와 프런트가 직접 비교한다. 백엔드로 보내지 않는다. */
  state: string;
  /** 인가 요청 주소와 백엔드 로그인 요청에 같은 값을 넣는다. */
  nonce: string;
  /** 백엔드 로그인 요청에만 넣는다. 주소에는 넣지 않는다. */
  codeVerifier: string;
  /** 로그인 후 돌아갈 경로. */
  next: string | null;
}

export type KakaoCallbackCheck =
  | { ok: true; code: string; pending: PendingKakaoLogin }
  | { ok: false; reason: "cancelled" | "invalid-state" };

// code_verifier에 쓸 수 있는 문자(RFC 7636). 백엔드도 같은 문자만 받는다.
const URL_SAFE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

/** 예측할 수 없는 문자열을 만든다. 글자마다 고르게 뽑히도록 범위를 벗어난 난수는 버린다. */
export function randomUrlSafeString(length: number): string {
  const limit = 256 - (256 % URL_SAFE_CHARS.length);
  let result = "";
  while (result.length < length) {
    for (const byte of globalThis.crypto.getRandomValues(new Uint8Array(length))) {
      if (byte < limit && result.length < length) result += URL_SAFE_CHARS[byte % URL_SAFE_CHARS.length];
    }
  }
  return result;
}

/** code_verifier를 SHA-256으로 해시해 base64url(패딩 없음)로 적는다. */
export async function createCodeChallenge(codeVerifier: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  const base64 = btoa(String.fromCharCode(...new Uint8Array(digest)));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * 카카오 인가 요청 주소와, 돌아왔을 때 필요한 값을 만든다.
 * scope는 넣지 않는다. 동의 항목을 받지 않으며, 넣으면 openid를 같이 넣어야 id_token이 나온다.
 */
export async function createKakaoAuthorization(options: {
  clientId: string;
  redirectUri: string;
  next?: string | null;
}): Promise<{ url: string; pending: PendingKakaoLogin }> {
  const pending: PendingKakaoLogin = {
    state: randomUrlSafeString(32),
    nonce: randomUrlSafeString(32),
    codeVerifier: randomUrlSafeString(64),
    next: options.next ?? null,
  };
  const params = new URLSearchParams({
    response_type: "code",
    client_id: options.clientId,
    redirect_uri: options.redirectUri,
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: await createCodeChallenge(pending.codeVerifier),
    code_challenge_method: "S256",
  });
  return { url: `${KAKAO_AUTHORIZE_URL}?${params.toString()}`, pending };
}

/** 저장해 둔 값을 해석한다. 형식이 맞지 않으면 null을 돌려준다. */
export function parsePendingKakaoLogin(saved: unknown): PendingKakaoLogin | null {
  if (typeof saved !== "object" || saved === null) return null;

  const { state, nonce, codeVerifier, next } = saved as Record<string, unknown>;
  if (typeof state !== "string" || !state) return null;
  if (typeof nonce !== "string" || nonce.length < 16 || nonce.length > 128) return null;
  if (typeof codeVerifier !== "string" || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)) return null;
  return { state, nonce, codeVerifier, next: typeof next === "string" ? next : null };
}

/**
 * 카카오에서 돌아온 주소를 확인한다. 사용자가 취소했거나, 우리가 보낸 요청의 응답이 아니면
 * 백엔드를 호출하지 않도록 실패로 돌려준다.
 */
export function checkKakaoCallback(
  query: { code: string | null; state: string | null; error: string | null },
  pending: PendingKakaoLogin | null,
): KakaoCallbackCheck {
  if (query.error) return { ok: false, reason: "cancelled" };
  if (!pending || !query.state || query.state !== pending.state) return { ok: false, reason: "invalid-state" };
  if (!query.code) return { ok: false, reason: "cancelled" };
  return { ok: true, code: query.code, pending };
}
