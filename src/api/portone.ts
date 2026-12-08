// 포트원 결제창. Store ID와 Channel Key는 결제창을 띄우는 데 쓰는 공개 값이다.
// API Secret은 백엔드에만 두고 프론트에는 절대 넣지 않는다.
const storeId = (import.meta.env.VITE_PORTONE_STORE_ID ?? "").trim();
const channelKey = (import.meta.env.VITE_PORTONE_CHANNEL_KEY ?? "").trim();

/** 결제창을 띄울 수 있는지. 두 값이 없으면 결제는 "준비 중"으로 둔다. */
export const isPortOneConfigured = Boolean(storeId && channelKey);

export type CardRegistrationResult =
  | { ok: true; billingKey: string }
  /**
   * mayReturn: 결제창이 결과 없이 끝났다. 휴대폰처럼 화면을 통째로 옮기는 방식이면
   * 결과가 돌아올 주소(redirectUrl)로 따로 오므로, 그때 이어 갈 수 있게 진행 기록을 지우지 않는다.
   */
  | { ok: false; message: string; mayReturn?: boolean };

interface CardRegistrationRequest {
  /** 서버가 준 등록 번호(registration_id). 서버가 이 값으로 등록 결과를 확인한다. */
  issueId: string;
  /** 서버가 준 고객 참조값(customer_ref). */
  customerId: string;
  /** 결제창에 보이는 이름. */
  issueName: string;
  /** 결제창에 보여 주기만 하는 금액. 실제 청구 금액은 서버가 정한다. */
  amount: number;
  /** 결제창이 화면을 옮겼다가 돌아올 주소. 대부분의 휴대폰 환경에서 필요하다. */
  redirectUrl: string;
}

const incompleteMessage = "카드 등록이 완료되지 않아 결제하지 않았습니다. 다시 시도해 주세요.";

/**
 * 카드 등록에 실패했을 때의 안내. 결제 대행사가 준 사유가 "카드 번호가 올바르지 않습니다"처럼
 * 짧은 안내면 덧붙이고, 설정 오류처럼 길고 기술적인 내용은 개발자 콘솔에만 남긴다.
 */
export function cardRegistrationFailureMessage(detail: unknown): string {
  const reason = typeof detail === "string" ? detail.trim() : "";
  if (!reason) return incompleteMessage;
  if (reason.length > 80 || /[{}]/.test(reason)) {
    console.error("포트원 카드 등록 실패:", reason);
    return incompleteMessage;
  }
  return `${incompleteMessage} (${reason})`;
}

/**
 * 포트원 창에서 정기결제용 카드를 등록하고 빌링키를 받는다. 이 단계에서는 돈이 나가지 않는다.
 * 창을 닫거나 등록에 실패하면 ok: false를 돌려준다.
 */
export async function requestCardRegistration(request: CardRegistrationRequest): Promise<CardRegistrationResult> {
  if (!isPortOneConfigured) return { ok: false, message: "결제창 설정이 없어 카드를 등록할 수 없습니다." };

  try {
    // 결제 화면에서만 쓰므로 필요할 때 불러온다.
    const PortOne = await import("@portone/browser-sdk/v2");
    const response = await PortOne.requestIssueBillingKey({
      storeId,
      channelKey,
      billingKeyMethod: "CARD",
      issueId: request.issueId,
      issueName: request.issueName,
      displayAmount: request.amount,
      currency: "KRW",
      customer: { customerId: request.customerId },
      redirectUrl: request.redirectUrl,
    });

    if (!response) return { ok: false, message: incompleteMessage, mayReturn: true };
    if (response.code !== undefined) return { ok: false, message: cardRegistrationFailureMessage(response.message) };
    // 수동 승인 설정에서는 빌링키 대신 이 값이 온다. 서버가 처리하지 않는 방식이다.
    if (!response.billingKey || response.billingKey === "NEEDS_CONFIRMATION") {
      return { ok: false, message: incompleteMessage };
    }
    return { ok: true, billingKey: response.billingKey };
  } catch (error) {
    return { ok: false, message: cardRegistrationFailureMessage(error instanceof Error ? error.message : undefined) };
  }
}
