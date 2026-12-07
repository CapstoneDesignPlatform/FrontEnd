/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_API_MODE?: "mock" | "http";
  /** 카카오 REST API 키. Client Secret은 백엔드에만 두고 여기에 넣지 않는다. */
  readonly VITE_KAKAO_CLIENT_ID?: string;
  /** 카카오 콘솔에 등록한 Redirect URI. 없으면 현재 주소의 /oauth/callback/kakao를 쓴다. */
  readonly VITE_KAKAO_REDIRECT_URI?: string;
  /** 포트원 상점 아이디(Store ID). 결제창을 띄우는 공개 값이다. API Secret은 여기에 넣지 않는다. */
  readonly VITE_PORTONE_STORE_ID?: string;
  /** 포트원 채널 키(Channel Key). 구독 결제(정기결제)용 채널의 값이다. */
  readonly VITE_PORTONE_CHANNEL_KEY?: string;
  readonly VITE_NAVER_CLIENT_ID?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_REDIRECT_URI?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
