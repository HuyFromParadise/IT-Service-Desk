import type {
  DepartmentRequest,
  DepartmentResponse,
} from "@/types/api";
import { api } from "@/lib/axios";

interface RequestOptions {
  signal?: AbortSignal;
}

/** `GET /api/departments` — all departments (no pagination). */
export async function getDepartments(
  options: RequestOptions = {},
): Promise<DepartmentResponse[]> {
  const { data } = await api.get<DepartmentResponse[]>("/departments", {
    signal: options.signal,
  });
  return data;
}

/** `GET /api/departments/{id}`. */
export async function getDepartment(
  id: number,
  options: RequestOptions = {},
): Promise<DepartmentResponse> {
  const { data } = await api.get<DepartmentResponse>(`/departments/${id}`, {
    signal: options.signal,
  });
  return data;
}

/** `POST /api/departments` — name and description only. */
export async function createDepartment(
  payload: DepartmentRequest,
): Promise<DepartmentResponse> {
  const { data } = await api.post<DepartmentResponse>("/departments", payload);
  return data;
}

/** `PUT /api/departments/{id}` — name and description only. */
export async function updateDepartment(
  id: number,
  payload: DepartmentRequest,
): Promise<DepartmentResponse> {
  const { data } = await api.put<DepartmentResponse>(
    `/departments/${id}`,
    payload,
  );
  return data;
}
