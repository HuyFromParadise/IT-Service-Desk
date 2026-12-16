import axios from "axios";
import { toApiError } from "./api-error";

/**
 * Browser HTTP client. Requests hit the Next.js BFF proxy (`/api/backend/*`),
 * which attaches the httpOnly access token and forwards to Spring Boot.
 * JavaScript can never read the token itself.
 */
export const api = axios.create({
  baseURL: "/api/backend",
  headers: { Accept: "application/json" },
});

api.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(toApiError(error)),
);
