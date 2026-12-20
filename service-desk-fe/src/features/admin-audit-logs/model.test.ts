import { describe, expect, it } from "vitest";
import type { AuditLogResponse, UserDetailResponse } from "@/types/api";
import {
  AUDIT_FILTER_KEYS,
  EMPTY_AUDIT_FILTERS,
  buildAuditDiff,
  buildAuditLogRows,
  describeAuditLog,
  filterAuditLogRows,
  humanizeAuditAction,
  relatedEntityHref,
  sortAuditLogRows,
  type AuditFilters,
} from "./model";

const USERS: UserDetailResponse[] = [
  {
    id: 1,
    fullName: "Admin One",
    email: "admin@company.com",
    status: "ACTIVE",
    departmentId: null,
    departmentName: null,
    roles: ["ROLE_ADMIN"],
  },
  {
    id: 2,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
];

const LOGS: AuditLogResponse[] = [
  {
    id: 10,
    userId: 1,
    action: "USER_STATUS_CHANGED",
    entityType: "User",
    entityId: 2,
    oldValue: "ACTIVE",
    newValue: "INACTIVE",
    ipAddress: "10.0.0.1",
    createdAt: "2026-12-19T09:00:00.000Z",
  },
  {
    id: 11,
    userId: null,
    action: "TICKET_CREATED",
    entityType: "Ticket",
    entityId: 42,
    oldValue: null,
    newValue: "SD-1042",
    ipAddress: "SYSTEM",
    createdAt: "2026-12-18T09:00:00.000Z",
  },
  {
    id: 12,
    userId: 2,
    action: "USER_LOGIN",
    entityType: "User",
    entityId: 2,
    oldValue: null,
    newValue: null,
    ipAddress: "10.0.0.9",
    createdAt: "2026-12-17T23:30:00.000Z",
  },
  {
    id: 13,
    userId: 99,
    action: "USER_ROLES_CHANGED",
    entityType: "User",
    entityId: 5,
    oldValue: "ROLE_EMPLOYEE",
    newValue: "ROLE_EMPLOYEE,ROLE_AGENT",
    ipAddress: "10.0.0.3",
    createdAt: "2026-12-16T12:00:00.000Z",
  },
];

function filters(overrides: Partial<AuditFilters> = {}): AuditFilters {
  return { ...EMPTY_AUDIT_FILTERS, ...overrides };
}

describe("audit log row building", () => {
  it("humanizes snake-case actions and keeps known acronyms", () => {
    expect(humanizeAuditAction("USER_STATUS_CHANGED")).toBe(
      "User Status Changed",
    );
    expect(humanizeAuditAction("TICKET_SLA_BREACHED")).toBe(
      "Ticket SLA Breached",
    );
    expect(humanizeAuditAction("USER_ID_VERIFIED")).toBe("User ID Verified");
  });

  it("resolves users, falls back to ids and System, and formats descriptions", () => {
    const rows = buildAuditLogRows(LOGS, USERS);
    expect(rows.map((row) => row.id)).toEqual([10, 11, 12, 13]);

    const statusChange = rows[0];
    expect(statusChange.userName).toBe("Admin One");
    expect(statusChange.userEmail).toBe("admin@company.com");
    expect(statusChange.actionLabel).toBe("User Status Changed");
    expect(statusChange.description).toBe("ACTIVE -> INACTIVE");

    expect(rows[1].userName).toBe("System");
    expect(rows[1].description).toBe("SD-1042");
    expect(rows[2].description).toBe("—");
    expect(rows[3].userName).toBe("User #99");
  });

  it("keeps helper description consistent", () => {
    expect(describeAuditLog(LOGS[0])).toBe("ACTIVE -> INACTIVE");
    expect(describeAuditLog(LOGS[1])).toBe("SD-1042");
    expect(describeAuditLog(LOGS[2])).toBe("—");
  });
});

describe("audit log filtering and sorting", () => {
  const rows = buildAuditLogRows(LOGS, USERS);

  it("declares the URL-backed filter keys", () => {
    expect(AUDIT_FILTER_KEYS).toEqual([
      "userId",
      "action",
      "entityType",
      "entityId",
      "from",
      "to",
    ]);
  });

  it("filters by user id and system actor", () => {
    expect(
      filterAuditLogRows(rows, filters({ userId: "1" })).map((row) => row.id),
    ).toEqual([10]);
    expect(
      filterAuditLogRows(rows, filters({ userId: "system" })).map(
        (row) => row.id,
      ),
    ).toEqual([11]);
  });

  it("filters by action, entity type and entity id", () => {
    expect(
      filterAuditLogRows(rows, filters({ action: "USER_LOGIN" })).map(
        (row) => row.id,
      ),
    ).toEqual([12]);
    expect(
      filterAuditLogRows(rows, filters({ entityType: "ticket" })).map(
        (row) => row.id,
      ),
    ).toEqual([11]);
    expect(
      filterAuditLogRows(rows, filters({ entityId: "2" })).map(
        (row) => row.id,
      ),
    ).toEqual([10, 12]);
    expect(
      filterAuditLogRows(rows, filters({ entityId: "abc" })),
    ).toEqual([]);
  });

  it("filters an inclusive local date range", () => {
    expect(
      filterAuditLogRows(rows, filters({ from: "2026-12-19", to: "2026-12-19" }))
        .map((row) => row.id),
    ).toEqual([10]);
    expect(
      filterAuditLogRows(rows, filters({ from: "2026-12-18", to: "2026-12-19" }))
        .map((row) => row.id),
    ).toEqual([10, 11]);
    expect(
      filterAuditLogRows(rows, filters({ to: "2026-12-17" })).map(
        (row) => row.id,
      ),
    ).toEqual([12, 13]);
  });

  it("combines filters", () => {
    expect(
      filterAuditLogRows(
        rows,
        filters({ entityType: "User", entityId: "2", userId: "2" }),
      ).map((row) => row.id),
    ).toEqual([12]);
  });

  it("sorts by timestamp, user, action and entity id", () => {
    expect(
      sortAuditLogRows(rows, "createdAt", "DESC").map((row) => row.id),
    ).toEqual([10, 11, 12, 13]);
    expect(
      sortAuditLogRows(rows, "createdAt", "ASC").map((row) => row.id),
    ).toEqual([13, 12, 11, 10]);
    expect(
      sortAuditLogRows(rows, "userName", "ASC").map((row) => row.id),
    ).toEqual([12, 10, 11, 13]);
    expect(
      sortAuditLogRows(rows, "actionLabel", "ASC").map((row) => row.id),
    ).toEqual([11, 12, 13, 10]);
    expect(
      sortAuditLogRows(rows, "entityId", "DESC").map((row) => row.id),
    ).toEqual([11, 13, 10, 12]);
  });

  it("keeps entries without an entity id last in both sort directions", () => {
    const rows = buildAuditLogRows(
      [
        ...LOGS,
        {
          ...LOGS[0],
          id: 14,
          entityType: "System",
          entityId: null,
        },
      ],
      USERS,
    );

    expect(
      sortAuditLogRows(rows, "entityId", "ASC").map((row) => row.id),
    ).toEqual([10, 12, 13, 11, 14]);
    expect(
      sortAuditLogRows(rows, "entityId", "DESC").map((row) => row.id),
    ).toEqual([11, 13, 10, 12, 14]);
  });

  it("builds related entity links only for supported entities", () => {
    expect(relatedEntityHref(rows[0])).toBe("/admin/users/2");
    expect(relatedEntityHref(rows[1])).toBe("/admin/tickets?ticket=42");
    expect(
      relatedEntityHref({ ...rows[0], entityType: "Department", entityId: 7 }),
    ).toBeNull();
    expect(relatedEntityHref({ ...rows[0], entityId: null })).toBeNull();
  });
});

describe("audit value diff", () => {
  it("marks values added or removed when one side is missing", () => {
    expect(buildAuditDiff(null, "SD-1042")).toEqual([
      {
        key: "value",
        field: "Value",
        before: null,
        after: "SD-1042",
        change: "added",
      },
    ]);
    expect(buildAuditDiff("ACTIVE", null)).toEqual([
      {
        key: "value",
        field: "Value",
        before: "ACTIVE",
        after: null,
        change: "removed",
      },
    ]);
    expect(buildAuditDiff("  ", "")).toEqual([]);
  });

  it("classifies plain string changes", () => {
    expect(buildAuditDiff("ACTIVE", "LOCKED")).toEqual([
      {
        key: "value",
        field: "Value",
        before: "ACTIVE",
        after: "LOCKED",
        change: "changed",
      },
    ]);
    expect(buildAuditDiff("ACTIVE", "ACTIVE")).toEqual([
      {
        key: "value",
        field: "Value",
        before: "ACTIVE",
        after: "ACTIVE",
        change: "unchanged",
      },
    ]);
  });

  it("diffs JSON objects field by field with added and removed fields", () => {
    const before = JSON.stringify({
      status: "OPEN",
      priority: "LOW",
      assignedTo: null,
    });
    const after = JSON.stringify({
      status: "IN_PROGRESS",
      priority: "LOW",
      departmentName: "IT Operations",
    });
    const diff = buildAuditDiff(before, after);

    expect(diff.find((entry) => entry.key === "status")).toMatchObject({
      field: "Status",
      before: "OPEN",
      after: "IN_PROGRESS",
      change: "changed",
    });
    expect(diff.find((entry) => entry.key === "priority")).toMatchObject({
      change: "unchanged",
    });
    expect(diff.find((entry) => entry.key === "assignedTo")).toMatchObject({
      field: "Assigned To",
      before: "null",
      after: null,
      change: "removed",
    });
    expect(diff.find((entry) => entry.key === "departmentName")).toMatchObject({
      field: "Department Name",
      before: null,
      after: "IT Operations",
      change: "added",
    });
  });

  it("falls back to a plain change when only one side is a JSON object", () => {
    expect(
      buildAuditDiff(JSON.stringify({ status: "OPEN" }), "OPEN"),
    ).toEqual([
      {
        key: "value",
        field: "Value",
        before: JSON.stringify({ status: "OPEN" }),
        after: "OPEN",
        change: "changed",
      },
    ]);
  });
});
