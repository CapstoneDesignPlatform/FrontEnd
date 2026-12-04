/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_API_MODE?: "mock" | "http";
  /** 카카오 REST API 키. Client Secret은 백엔드에만 두고 여기에 넣지 않는다. */
  readonly VITE_KAKAO_CLIENT_ID?: string;
  /** 카카오 콘솔에 등록한 Redirect URI. 없으면 현재 주소의 /oauth/callback/kakao를 쓴다. */
  readonly VITE_KAKAO_REDIRECT_URI?: string;
  readonly VITE_NAVER_CLIENT_ID?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_REDIRECT_URI?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
