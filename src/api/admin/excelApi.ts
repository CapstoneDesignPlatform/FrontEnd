import { userInstance } from "../instance";

const downloadExcel = async (
  url: string,
  filename: string,
  params?: Record<string, string | undefined>,
) => {
  const response = await userInstance.get(url, {
    responseType: "blob",
    validateStatus: () => true,
    params,
  });

  const contentTypeHeader = response.headers["content-type"];
  const contentType = typeof contentTypeHeader === "string" ? contentTypeHeader : "";
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Excel 다운로드에 실패했습니다. (HTTP ${response.status})`);
  }
  if (!contentType.toLowerCase().includes("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")) {
    throw new Error("서버가 Excel 파일을 반환하지 않았습니다.");
  }

  const blob = new Blob([response.data], {
    type: contentType,
  });
  if (blob.size === 0) throw new Error("다운로드한 Excel 파일이 비어 있습니다.");
  const contentDispositionHeader = response.headers["content-disposition"];
  const contentDisposition = typeof contentDispositionHeader === "string" ? contentDispositionHeader : "";
  const encodedName = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plainName = contentDisposition.match(/filename="?([^";]+)"?/i)?.[1];
  let serverFilename = filename;
  try {
    if (encodedName) serverFilename = decodeURIComponent(encodedName);
    else if (plainName) serverFilename = plainName;
  } catch {
    serverFilename = filename;
  }
  serverFilename = serverFilename.replace(/[\\/:*?"<>|]/g, "_");
  const url2 = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url2;
  a.download = serverFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url2);
};

export const downloadExpertListExcel = () =>
  downloadExcel(
    "/admin/excel/experts",
    `전문가목록_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );

export const downloadExpertDetailExcel = (userId: number) =>
  downloadExcel(
    `/admin/excel/experts/${userId}`,
    `전문가상세_${userId}_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );

export const downloadClientListExcel = (keyword = "") =>
  downloadExcel(
    `/admin/excel/clients${keyword.trim() ? `?keyword=${encodeURIComponent(keyword.trim())}` : ""}`,
    `의뢰인목록_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );

export const downloadAnnouncementListExcel = () =>
  downloadExcel(
    "/admin/excel/announcements",
    `의뢰현황_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );

export const downloadAnnouncementDetailExcel = (code: string) =>
  downloadExcel(
    `/admin/excel/announcements/${code}`,
    `의뢰상세_${code}_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );

export const downloadClientDetailExcel = (userId: number) =>
  downloadExcel(
    `/admin/excel/clients/${userId}`,
    `client_detail_${userId}_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );
