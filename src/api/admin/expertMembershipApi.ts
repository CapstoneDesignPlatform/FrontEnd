import { mapExpertMembershipPage, type ExpertMembershipPage } from "../../app/utils/adminExpertMembership";
import { userInstance } from "../instance";

/** 한 쪽에 보여줄 전문가 수. */
export const EXPERT_MEMBERSHIP_PAGE_SIZE = 20;

/**
 * GET /admin/experts. 관리자 화면에서 전문가별 회원등급을 본다.
 * keyword는 이름·이메일·연락처·전문 분야에서 찾는다. page는 0부터 센다.
 *
 * 지금 서버는 쪽을 나누지 않고 전체 목록을 보내므로(page·size는 무시된다) 받은 목록에서 한 쪽을 잘라 쓴다.
 * 쪽을 나눠 보내던 예전 서버와도 맞도록 page·size는 그대로 보낸다.
 */
export async function getExpertMemberships(page: number, keyword: string): Promise<ExpertMembershipPage> {
  const response = await userInstance.get<unknown>("/admin/experts", {
    params: { page, size: EXPERT_MEMBERSHIP_PAGE_SIZE, ...(keyword ? { keyword } : {}) },
  });
  return mapExpertMembershipPage(response.data, page, EXPERT_MEMBERSHIP_PAGE_SIZE);
}
