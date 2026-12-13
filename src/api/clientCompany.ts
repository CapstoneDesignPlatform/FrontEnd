import { apiClient, ApiError } from './apiClient';
import { isMissingCompany, requireClientInfoId } from './companyInfoModel';

export interface ClientCompany {
  id: number;
  companyName?: string | null;
  businessNumber?: string | null;
  representativeName?: string | null;
  address?: string | null;
  contact?: string | null;
  email?: string | null;
  website?: string | null;
  description?: string | null;
}

/** Only the backend's explicit missing-company response means registration is needed. */
export async function getMyCompanyInfo(signal?: AbortSignal): Promise<ClientCompany | null> {
  try {
    const company = await apiClient.get<ClientCompany>('/client-info', { signal });
    requireClientInfoId(company);
    return company;
  } catch (error) {
    if (error instanceof ApiError && isMissingCompany(error.status, error.message)) return null;
    throw error;
  }
}
