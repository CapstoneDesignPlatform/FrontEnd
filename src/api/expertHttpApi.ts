import type {
  CreateBidResponseDto,
  ExpertProfileResponseDto,
  ExpertSignupResponseDto,
  JobPostDetailResponseDto,
  JobPostListResponseDto,
  MyBidsResponseDto,
} from "../types/expert";
import { apiClient } from "./apiClient";
import Cookies from "js-cookie";
import { clearAuthTokens, persistAuthTokens, type AuthTokenPayload } from "./authTokens";
import {
  mapBidDtoToVM,
  mapCreateBidResponseDtoToVM,
  mapCreateBidRequestToDto,
  mapExpertProfileDtoToVM,
  mapExpertProfileVMToUpdateDto,
  mapExpertSignupResponseToProfileVM,
  mapExpertSignupRequestToDto,
  mapJobPostDetailDtoToVM,
  mapJobPostListDtoToVM,
} from "./expertMappers";
import type { ExpertApi } from "./expertApiTypes";

export const expertHttpApi: ExpertApi = {
  async registerExpert(payload) {
    const dto = mapExpertSignupRequestToDto(payload);
    const response =
      (await apiClient.post<ExpertSignupResponseDto | undefined>(
        "/auth/signup",
        { body: dto },
      )) ?? {};
    clearAuthTokens();
    let tokens: AuthTokenPayload | undefined = response;
    if (response.loginRequired || response.login_required || !(response.accessToken || response.access_token)) {
      try {
        const login = await apiClient.post<AuthTokenPayload & { role: string }>("/auth/login", {
          body: { email: dto.email.trim(), password: dto.password },
        });
        tokens = login?.role === "EXPERT" ? login : undefined;
      } catch {
        // Registration succeeded. Manual login can resume verification.
        tokens = undefined;
      }
    }
    const hasAccessToken = !!tokens && persistAuthTokens(tokens);
    if (hasAccessToken) Cookies.set("USER_ROLE", "EXPERT", { expires: 1 });

    return {
      hasAccessToken,
      loginRequired: !hasAccessToken,
      profile: mapExpertSignupResponseToProfileVM(response, payload),
    };
  },

  async getExpertJobs(query = { page: 1, size: 20, sort: "posted_at_desc" as const }) {
    const response = await apiClient.get<JobPostListResponseDto>("/expert/job-posts", {
      query: {
        page: query.page,
        size: query.size,
        sort: query.sort,
      },
    });

    return mapJobPostListDtoToVM(response);
  },

  async getExpertJobDetail(id) {
    const response = await apiClient.get<JobPostDetailResponseDto>(
      `/expert/job-posts/${id}`,
    );

    return mapJobPostDetailDtoToVM(response);
  },

  async createBid(payload) {
    const dto = mapCreateBidRequestToDto(payload);
    const response = await apiClient.post<CreateBidResponseDto>(
      `/expert/job-posts/${encodeURIComponent(payload.announcementCode)}/bids`,
      { body: { bid_amount: dto.bid_amount } },
    );

    return mapCreateBidResponseDtoToVM(response);
  },

  async updateBid(payload) {
    const dto = mapCreateBidRequestToDto(payload);
    const response = await apiClient.patch<CreateBidResponseDto>(
      `/expert/job-posts/${encodeURIComponent(payload.announcementCode)}/bids`,
      { body: { bid_amount: dto.bid_amount } },
    );
    return mapCreateBidResponseDtoToVM(response);
  },

  async getMyBids() {
    const response = await apiClient.get<MyBidsResponseDto>("/expert/me/bids");

    return response.items.map(mapBidDtoToVM);
  },

  async getExpertProfile() {
    const response = await apiClient.get<ExpertProfileResponseDto>(
      "/expert/me/profile",
    );

    return mapExpertProfileDtoToVM(response);
  },

  async updateExpertProfile(profile) {
    const response = await apiClient.patch<ExpertProfileResponseDto>(
      "/expert/me/profile",
      { body: mapExpertProfileVMToUpdateDto(profile) },
    );

    return mapExpertProfileDtoToVM(response);
  },
};
