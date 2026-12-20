import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { invalidateCategoryCaches } from "./cache";

describe("invalidateCategoryCaches", () => {
  it("invalidates category, ticket, dashboard, report and audit caches", () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    invalidateCategoryCaches(client);

    for (const key of [
      ["categories"],
      ["tickets"],
      ["ticket-detail"],
      ["my-requests"],
      ["dashboard", "admin"],
      ["dashboard", "manager"],
      ["reports"],
      ["audit-logs"],
    ]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: key });
    }
  });
});
