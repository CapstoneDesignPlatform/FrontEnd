import type { MembershipGrade } from "../../api/subscriptionMappers";

/** 관리자 화면에 보여줄 전문가 한 명의 회원등급 정보. 서버가 주지 않은 글자 값은 빈 문자열이다. */
export interface ExpertMembershipRow {
  userId: number;
  /** 화면에 적는 회원번호. 전문가 목록 화면과 같은 형식(EX-000123)이다. */
  memberNumber: string;
  name: string;
  businessName: string;
  representativeName: string;
  phone: string;
  businessNumber: string;
  email: string;
  /** 서버가 등급을 주지 않았거나 모르는 등급이면 null이다. */
  grade: MembershipGrade | null;
  /** 전문가 인증을 마쳤는지. */
  approved: boolean;
}

export interface ExpertMembershipPage {
  rows: ExpertMembershipRow[];
  /** 지금 쪽 번호. 0부터 센다. */
  page: number;
  totalPages: number;
  totalCount: number;
}

const formatError = "전문가 목록 응답 형식을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function grade(value: unknown): MembershipGrade | null {
  const name = text(value).toLowerCase();
  return name === "business" || name === "special" || name === "premium" ? name : null;
}

function toRows(items: unknown[]): ExpertMembershipRow[] {
  const rows: ExpertMembershipRow[] = [];
  for (const item of items) {
    if (!isRecord(item)) continue;
    const userId = count(item.userId);
    if (!userId) continue;
    rows.push({
      userId,
      memberNumber: `EX-${String(userId).padStart(6, "0")}`,
      name: text(item.name),
      businessName: text(item.businessName),
      representativeName: text(item.representativeName),
      phone: text(item.phone),
      businessNumber: text(item.businessNumber),
      email: text(item.email),
      grade: grade(item.membershipGrade),
      approved: text(item.verificationStatus) === "APPROVED",
    });
  }
  return rows;
}

/**
 * 관리자 전문가 목록(GET /admin/experts) 응답을 화면용으로 바꾼다. 응답은 { success, message, data } 모양이다.
 *
 * 지금 서버는 data에 전체 목록을 한 번에 보낸다. 그래서 화면에서 쪽을 나눈다(page는 0부터, 한 쪽에 pageSize명).
 * 목록이 줄어 page가 범위를 벗어나면 마지막 쪽을 돌려준다.
 *
 * 예전 서버처럼 data에 한 쪽만 담아 보내는 응답({ content, totalPages, ... })도 읽는다. 이때 쪽 정보는
 * 목록과 같은 자리에 있거나 page 안에 따로 들어 있고, page·pageSize 인자는 쓰지 않는다.
 */
export function mapExpertMembershipPage(value: unknown, page = 0, pageSize = 20): ExpertMembershipPage {
  if (isRecord(value) && Array.isArray(value.data)) {
    const all = toRows(value.data);
    const size = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 20;
    const totalPages = Math.max(Math.ceil(all.length / size), 1);
    const current = Math.min(Number.isSafeInteger(page) && page > 0 ? page : 0, totalPages - 1);
    return {
      rows: all.slice(current * size, (current + 1) * size),
      page: current,
      totalPages,
      totalCount: all.length,
    };
  }

  const body = isRecord(value) && isRecord(value.data) ? value.data : value;
  if (!isRecord(body) || !Array.isArray(body.content)) throw new Error(formatError);
  const paging = isRecord(body.page) ? body.page : body;
  const rows = toRows(body.content);

  return {
    rows,
    page: count(paging.number) ?? 0,
    totalPages: Math.max(count(paging.totalPages) ?? 1, 1),
    totalCount: count(paging.totalElements) ?? rows.length,
  };
}
