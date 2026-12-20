import { api } from "@/lib/axios";
import type {
  SlaPolicyRequest,
  SlaPolicyResponse,
} from "@/types/api";

interface RequestOptions {
  signal?: AbortSignal;
}

/** `GET /api/sla/policies` — returns every SLA policy. */
export async function getSlaPolicies(
  options: RequestOptions = {},
): Promise<SlaPolicyResponse[]> {
  const { data } = await api.get<SlaPolicyResponse[]>("/sla/policies", {
    signal: options.signal,
  });
  return data;
}

/**
 * `POST /api/sla/policies` — admin creates (the backend upserts by priority,
 * so the UI blocks duplicate priorities before submitting).
 */
export async function createSlaPolicy(
  payload: SlaPolicyRequest,
): Promise<SlaPolicyResponse> {
  const { data } = await api.post<SlaPolicyResponse>("/sla/policies", payload);
  return data;
}

/**
 * `PUT /api/sla/policies/{id}` — full update; also used to toggle `active`
 * because the backend has no PATCH status or delete endpoint.
 */
export async function updateSlaPolicy(
  id: number,
  payload: SlaPolicyRequest,
): Promise<SlaPolicyResponse> {
  const { data } = await api.put<SlaPolicyResponse>(
    `/sla/policies/${id}`,
    payload,
  );
  return data;
}
