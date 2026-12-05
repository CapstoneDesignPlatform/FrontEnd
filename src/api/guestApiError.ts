/**
 * 비회원 API가 거절한 요청. 서버는 오류 코드 없이 HTTP 상태와 message만 내려주므로 그 둘로 구분한다.
 * status는 HTTP 상태이고, 응답을 받지 못했으면 0이다. message는 사용자에게 그대로 보여줘도 되는 문구다.
 */
export class GuestApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "GuestApiError";
    this.status = status;
  }
}
