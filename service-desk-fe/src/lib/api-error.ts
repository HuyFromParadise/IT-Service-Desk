import axios from "axios";
import type { ApiErrorResponse } from "@/types/api";

export interface NormalizedApiError {
  /** HTTP status, or 0 when the request never reached the server. */
  status: number;
  message: string;
  fieldErrors: Record<string, string>;
}

const NETWORK_MESSAGE =
  "Unable to reach the server. Check your connection and try again.";
const GENERIC_MESSAGE = "Something went wrong. Please try again.";

function isNormalizedApiError(value: unknown): value is NormalizedApiError {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<NormalizedApiError>;
  return (
    typeof candidate.status === "number" &&
    typeof candidate.message === "string" &&
    typeof candidate.fieldErrors === "object" &&
    candidate.fieldErrors !== null
  );
}

/** Convert any thrown value into a safe, user-presentable error. */
export function toApiError(error: unknown): NormalizedApiError {
  if (isNormalizedApiError(error)) return error;

  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0;
    const data = error.response?.data as Partial<ApiErrorResponse> | undefined;
    const serverMessage = data?.message?.trim();

    const message = serverMessage
      ? serverMessage
      : status === 0
        ? NETWORK_MESSAGE
        : `Request failed with status ${status}`;

    return {
      status,
      message,
      fieldErrors: data?.validationErrors ?? {},
    };
  }

  return {
    status: 0,
    message: GENERIC_MESSAGE,
    fieldErrors: {},
  };
}
