import { userInstance } from "../instance";

export interface AdminClientSummary {
  userId: number;
  name: string;
  email: string;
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
    `/admin/announcements/${announcementCode}`,
  );
  return response.data;
};

export const updateAnnouncementStatus = async (
  announcementCode: string,
  status: string,
) => {
  const response = await userInstance.patch(
    `/admin/announcements/${announcementCode}/status`,
    { status },
  );
  return response.data;
};
