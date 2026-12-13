import { userInstance } from "../instance";

export interface AdminClientSummary {
  userId: number;
  name: string;
  email: string;
  phone?: string | null;
  companyName: string | null;
  businessNumber: string | null;
  createdAt: string;
}

export interface AdminAnnouncementSummary {
  id: number;
  announcementCode: string;
  companyName: string;
  clientName: string;
  membershipType: "회원" | "비회원";
  purpose: string;
  industry: string;
  status: string;
  progressStep?: string | null;
  businessNumber?: string | null;
  clientContact?: string | null;
  bidCount: number;
  createdAt: string;
}

export const getClientList = async (keyword = "", page = 0, size = 20) => {
  const response = await userInstance.get("/admin/clients", {
    params: { keyword: keyword.trim() || undefined, page, size },
  });
  return response.data;
};

export const getAnnouncementList = async () => {
  const response = await userInstance.get<{ success: boolean; data: AdminAnnouncementSummary[] }>("/admin/announcements");
  if (!response.data.success || !Array.isArray(response.data.data)) {
    throw new Error("의뢰 목록 응답을 확인할 수 없습니다.");
  }
  return response.data;
};

export const getClientDetail = async (userId: number) => {
  const response = await userInstance.get(`/admin/clients/${userId}`);
  return response.data;
};

export const getAnnouncementsByClient = async (userId: number) => {
  const response = await userInstance.get(
    `/admin/clients/${userId}/announcements`,
  );
  return response.data;
};

export const getAnnouncementDetail = async (announcementCode: string) => {
  const response = await userInstance.get(
    `/admin/announcements/${encodeURIComponent(announcementCode)}`,
  );
  return response.data;
};

export const updateAnnouncementStatus = async (
  announcementCode: string,
  status: string,
) => {
  const response = await userInstance.patch(
    `/admin/announcements/${encodeURIComponent(announcementCode)}/status`,
    { status },
  );
  return response.data;
};

export interface AdminAnnouncementDetail {
  id: number; announcementCode: string; companyName: string | null; clientName: string | null;
  clientContact: string | null; businessNumber: string | null; address: string | null; email: string | null;
  purpose: string; industry: string; businessOwnerType: string; requiredLicense: string | null;
  capital: number | string | null; capitalScale: number | string | null; status: string;
  progressStep: string | null; createdAt: string | null;
  bids: Array<{ bidId: number; expertName: string | null; expertCompany: string | null;
    expertContact: string | null; bidAmount: number | string | null; bidStatus: string; submittedAt: string | null }>;
}
