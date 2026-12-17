import axios from "axios";
import { toApiError } from "@/lib/api-error";
import type { RegisterRequest, UserResponse } from "@/types/api";
import type {
  LoginValues,
  RegisterValues,
  ResetPasswordValues,
} from "./schemas";

/**
 * Same-origin BFF client. The Next.js route handlers under `/api/auth/*`
 * talk to Spring Boot, set httpOnly cookies and never return raw tokens.
 */
const authClient = axios.create({
  headers: { "Content-Type": "application/json" },
});

authClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(toApiError(error)),
);

export type LoginPayload = Pick<
  LoginValues,
  "email" | "password" | "rememberMe"
>;

export async function login(payload: LoginPayload): Promise<UserResponse> {
  const { data } = await authClient.post<UserResponse>(
    "/api/auth/login",
    payload,
  );
  return data;
}

export async function register(
  input: RegisterValues,
): Promise<UserResponse> {
  const payload: RegisterRequest = {
    fullName: input.fullName,
    email: input.email,
    password: input.password,
  };
  const { data } = await authClient.post<UserResponse>(
    "/api/auth/register",
    payload,
  );
  return data;
}

/** Current user profile hydrated from the httpOnly session cookies. */
export async function getMe(): Promise<UserResponse> {
  const { data } = await authClient.get<UserResponse>("/api/auth/me");
  return data;
}

/** Rotate the session cookies (the axios interceptor does this automatically). */
export async function refresh(): Promise<void> {
  await authClient.post("/api/auth/refresh");
}

/** Revoke the refresh token upstream and clear the httpOnly cookies. */
export async function logout(): Promise<void> {
  await authClient.post("/api/auth/logout");
}

/**
 * Backend gap: no `/api/auth/forgot-password` endpoint exists yet.
 * Always resolve so the UI shows the neutral "check your inbox" panel and
 * never reveals whether an account exists.
 */
export async function forgotPassword(email: string): Promise<void> {
  void email;
}

/**
 * Backend gap: no `/api/auth/reset-password` endpoint exists yet.
 * Validated client-side and acknowledged with a neutral success panel.
 */
export async function resetPassword(
  input: ResetPasswordValues,
): Promise<void> {
  void input;
}
