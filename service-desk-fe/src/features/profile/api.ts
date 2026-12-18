import { api } from "@/lib/axios";
import type { UpdateUserRequest, UserDetailResponse } from "@/types/api";
import type { ChangePasswordValues } from "./model";

/** `GET /api/users/{id}` — self access is allowed by the backend. */
export async function getProfile(userId: number): Promise<UserDetailResponse> {
  const { data } = await api.get<UserDetailResponse>(`/users/${userId}`);
  return data;
}

/** `PUT /api/users/{id}` — self-service name update; email stays read-only. */
export async function updateProfile(
  userId: number,
  payload: UpdateUserRequest,
): Promise<UserDetailResponse> {
  const { data } = await api.put<UserDetailResponse>(
    `/users/${userId}`,
    payload,
  );
  return data;
}

/**
 * Backend gap: no change-password endpoint exists yet. Validate client-side
 * and acknowledge, matching the forgot/reset password flow.
 */
export async function changePassword(
  input: ChangePasswordValues,
): Promise<void> {
  void input;
}
