import { ApiClient, ApiError } from "./apiClient";
import { authenticatedFetch } from "./authRefresh";
import { getStoredAccessToken } from "./authTokens";

export interface ClientAnnouncementFile {
  fileId: number;
  fileName: string;
  size: number;
  contentType: string;
  attached: boolean;
  uploadedAt: string;
}

const client = new ApiClient();

export const clientAnnouncementFilesApi = {
  upload(file: File) {
    const body = new FormData();
    body.append("file", file);
    return client.post<ClientAnnouncementFile>("/client/announcement-files", { body });
  },

  delete(fileId: number) {
    return client.request<void>(`/client/announcement-files/${fileId}`, { method: "DELETE" });
  },

  async download(fileId: number) {
    const token = getStoredAccessToken();
    const headers = new Headers({ Accept: "*/*" });
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await authenticatedFetch(
      `/api/client/announcement-files/${fileId}/download`,
      { method: "GET", credentials: "include", headers },
      Boolean(token),
    );
    if (!response.ok) {
      const contentType = response.headers.get("content-type") ?? "";
      const payload = contentType.includes("application/json") ? await response.json() : await response.text();
      throw new ApiError(response.status, payload);
    }
    return response.blob();
  },
};
