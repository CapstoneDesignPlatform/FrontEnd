import axios, { AxiosInstance, InternalAxiosRequestConfig } from "axios";
import { isPublicAuthRequest, canRefreshRequest } from "./authRequestPolicy";
import { getAuthSessionId, getStoredAccessToken } from "./authTokens";

import { authRefresh } from "./authRefresh";

type SessionConfig = InternalAxiosRequestConfig & { authSessionId?: string; authRetried?: boolean; authManaged?: boolean };

export const instance: AxiosInstance = axios.create({
  baseURL: "",
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

export const userInstance = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

userInstance.interceptors.request.use(
  (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
    const token = getStoredAccessToken();

    if (token && config.headers && !config.headers.has("Authorization") && !isPublicAuthRequest(config.url)
      && canRefreshRequest(config.url ?? "", config.headers)) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    if (!(config as SessionConfig).authRetried) {
      (config as SessionConfig).authSessionId = getAuthSessionId();
      (config as SessionConfig).authManaged = !!token && config.headers.get("Authorization") === `Bearer ${token}`;
    }
    return config;
  },
  (error: unknown) => {
    return Promise.reject(error);
  },
);

userInstance.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || error.response?.status !== 401 || !error.config) throw error;
    const config = error.config as SessionConfig;
    const sent = config.headers.get("Authorization");
    if (!config.authManaged || typeof sent !== "string" || !sent.startsWith("Bearer ") || !canRefreshRequest(config.url ?? "", config.headers)) throw error;
    const token = sent.slice(7);
    if (config.authRetried) { authRefresh.expire(token, config.authSessionId); throw error; }
    const nextToken = await authRefresh.recover(token, config.authSessionId);
    if (!nextToken || !authRefresh.sameSession(config.authSessionId)) throw error;
    if (config.signal?.aborted) throw new axios.CanceledError();
    config.authRetried = true;
    config.headers.set("Authorization", `Bearer ${nextToken}`);
    return userInstance.request(config);
  },
);
