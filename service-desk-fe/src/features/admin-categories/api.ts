import { api } from "@/lib/axios";
import type { CategoryRequest, CategoryResponse } from "@/types/api";

interface RequestOptions {
  signal?: AbortSignal;
}

/** `GET /api/categories` — admins may request inactive categories too. */
export async function getCategories(
  options: RequestOptions & { includeInactive?: boolean } = {},
): Promise<CategoryResponse[]> {
  const { data } = await api.get<CategoryResponse[]>("/categories", {
    params: options.includeInactive ? { includeInactive: true } : {},
    signal: options.signal,
  });
  return data;
}

/** `POST /api/categories` — create a category. */
export async function createCategory(
  payload: CategoryRequest,
): Promise<CategoryResponse> {
  const { data } = await api.post<CategoryResponse>("/categories", payload);
  return data;
}

/** `PUT /api/categories/{id}` — update name, description, department and status. */
export async function updateCategory(
  id: number,
  payload: CategoryRequest,
): Promise<CategoryResponse> {
  const { data } = await api.put<CategoryResponse>(
    `/categories/${id}`,
    payload,
  );
  return data;
}

/** `PATCH /api/categories/{id}/status?active=` — activate or deactivate. */
export async function updateCategoryStatus(
  id: number,
  active: boolean,
): Promise<CategoryResponse> {
  const { data } = await api.patch<CategoryResponse>(
    `/categories/${id}/status`,
    null,
    { params: { active } },
  );
  return data;
}
