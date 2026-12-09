import Cookies from "js-cookie";

const ACCESS_TOKEN_COOKIE_KEY = "ACCESS_TOKEN";
const REFRESH_TOKEN_COOKIE_KEY = "REFRESH_TOKEN";
const ACCESS_TOKEN_STORAGE_KEY = "serviceplatform.accessToken";
const REFRESH_TOKEN_STORAGE_KEY = "serviceplatform.refreshToken";

export interface AuthTokenPayload {
  accessToken?: string | null;
  access_token?: string | null;
  refreshToken?: string | null;
  refresh_token?: string | null;
}

function getLocalStorage() {
  return typeof window === "undefined" ? null : window.localStorage;
}

export function getStoredAccessToken() {
  return (
    getLocalStorage()?.getItem(ACCESS_TOKEN_STORAGE_KEY) ??
    Cookies.get(ACCESS_TOKEN_COOKIE_KEY)
  );
}

export function getStoredRefreshToken() {
  return getLocalStorage()?.getItem(REFRESH_TOKEN_STORAGE_KEY) ?? Cookies.get(REFRESH_TOKEN_COOKIE_KEY);
}

const SESSION_KEY = "serviceplatform.sessionId";
export function getAuthSessionId() {
  const storage = getLocalStorage();
  if (!getStoredAccessToken()) return undefined;
  let id = storage?.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    storage?.setItem(SESSION_KEY, id);
  }
  return id;
}

export function persistAuthTokens(payload: AuthTokenPayload, preserveSession = false) {
  const accessToken = payload.accessToken ?? payload.access_token;
  const refreshToken = payload.refreshToken ?? payload.refresh_token;
  const storage = getLocalStorage();

  if (accessToken && !preserveSession) storage?.setItem(SESSION_KEY, crypto.randomUUID());

  if (accessToken) {
    storage?.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
    Cookies.set(ACCESS_TOKEN_COOKIE_KEY, accessToken, { expires: 1 });
  }

  if (refreshToken) {
    storage?.setItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken);
    Cookies.set(REFRESH_TOKEN_COOKIE_KEY, refreshToken, { expires: 7 });
  }

  if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-session-changed"));
  return Boolean(accessToken);
}

export function clearAuthTokens() {
  const storage = getLocalStorage();

  storage?.removeItem(SESSION_KEY);
  storage?.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  storage?.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  Cookies.remove(ACCESS_TOKEN_COOKIE_KEY);
  Cookies.remove(REFRESH_TOKEN_COOKIE_KEY);
  Cookies.remove("USER_ROLE");
  Cookies.remove("CLIENT_INFO_ID");
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem("admin-auth");
    window.dispatchEvent(new Event("auth-session-changed"));
  }
}
