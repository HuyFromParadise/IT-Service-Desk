import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { invalidateDepartmentCaches } from "./cache";

describe("invalidateDepartmentCaches", () => {
  it("invalidates department, user, ticket, dashboard, category and audit caches", () => {
    const client = new QueryClient();
    client.setQueryData(["departments"], []);
    client.setQueryData(["admin-users", "all"], []);
    client.setQueryData(["tickets", "admin", "all"], []);
    client.setQueryData(["dashboard", "admin"], {});
    client.setQueryData(["categories"], []);
    client.setQueryData(["ticket-detail", 1], {});
    client.setQueryData(["audit-logs", "all"], []);
    const invalidate = vi.spyOn(client, "invalidateQueries");

    invalidateDepartmentCaches(client);

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["departments"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["department"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin-users"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["tickets", "admin"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["dashboard", "admin"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["categories"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["ticket-detail"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["audit-logs"] });
  });
});
