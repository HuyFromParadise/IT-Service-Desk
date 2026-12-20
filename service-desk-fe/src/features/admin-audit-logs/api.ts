import { api } from "@/lib/axios";
import type { AuditLogResponse, Page } from "@/types/api";

const PAGE_SIZE = 100;

interface RequestOptions {
  signal?: AbortSignal;
}

async function getAuditLogsPage(
  page: number,
  signal?: AbortSignal,
): Promise<Page<AuditLogResponse>> {
  const { data } = await api.get<Page<AuditLogResponse>>("/admin/audit-logs", {
    params: { page, size: PAGE_SIZE },
    signal,
  });
  return data;
}

/**
 * Read-only audit log feed. The backend `GET /api/admin/audit-logs` only
 * accepts `userId`, `entityType` / `entityId` and pageable parameters — there
 * is no `action` or date range filter, and filters are not combined. Fetch all
 * pages at size 100 and let the page apply every filter client-side with
 * consistent AND semantics.
 */
export async function getAuditLogs(
  options: RequestOptions = {},
): Promise<AuditLogResponse[]> {
  const first = await getAuditLogsPage(0, options.signal);
  const totalPages = Math.max(1, first.totalPages);
  const logs = new Map<number, AuditLogResponse>();
  for (const log of first.content) logs.set(log.id, log);

  for (let page = 1; page < totalPages; page += 1) {
    const next = await getAuditLogsPage(page, options.signal);
    for (const log of next.content) logs.set(log.id, log);
  }

  return [...logs.values()];
}
