import { guestLookupMockApi } from "../mocks/guestLookup";
import type { GuestLookupApi } from "../types/guestLookup";
import { shouldUseMockApi } from "./apiMode";

/**
 * 비회원 휴대폰 인증과 의뢰 조회. 서버 API가 아직 없어서 예시 모드에서만 동작하고,
 * 실제 서버 모드에서는 null이다. 화면은 null이면 "준비 중"으로 안내한다.
 */
export const guestLookupApi: GuestLookupApi | null = shouldUseMockApi ? guestLookupMockApi : null;
