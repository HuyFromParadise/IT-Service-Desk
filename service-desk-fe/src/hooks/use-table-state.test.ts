import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseTableState,
  serializeTableState,
  useTableState,
  type TableState,
} from "./use-table-state";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  pathname: "/manager/tickets",
  search: "",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
  usePathname: () => mocks.pathname,
  useSearchParams: () => new URLSearchParams(mocks.search),
}));

const DEFAULTS = { page: 1, size: 10, sortBy: "createdAt", direction: "DESC" as const };

describe("parseTableState", () => {
  it("uses defaults for an empty query string", () => {
    expect(parseTableState("", DEFAULTS)).toEqual({
      page: 1,
      size: 10,
      sortBy: "createdAt",
      direction: "DESC",
      filters: {},
    } satisfies TableState);
  });

  it("parses pagination, sorting and filters", () => {
    expect(
      parseTableState(
        "?page=3&size=20&sortBy=priority&direction=asc&status=OPEN&priority=HIGH",
        DEFAULTS,
      ),
    ).toEqual({
      page: 3,
      size: 20,
      sortBy: "priority",
      direction: "ASC",
      filters: { status: "OPEN", priority: "HIGH" },
    });
  });

  it("falls back for invalid numbers and directions", () => {
    expect(
      parseTableState("?page=0&size=-5&direction=sideways", DEFAULTS),
    ).toEqual({
      page: 1,
      size: 10,
      sortBy: "createdAt",
      direction: "DESC",
      filters: {},
    });
  });

  it("limits filters to the configured keys and drops blank values", () => {
    expect(
      parseTableState("?status=OPEN&keyword=&department=2&page=2", {
        ...DEFAULTS,
        filterKeys: ["status", "keyword"],
      }),
    ).toEqual({
      page: 2,
      size: 10,
      sortBy: "createdAt",
      direction: "DESC",
      filters: { status: "OPEN" },
    });
  });
});

describe("serializeTableState", () => {
  it("omits values that match the defaults", () => {
    expect(
      serializeTableState(
        { page: 1, size: 10, sortBy: "createdAt", direction: "DESC", filters: {} },
        DEFAULTS,
      ),
    ).toBe("");
  });

  it("serializes non-default pagination, sorting and filters", () => {
    expect(
      serializeTableState(
        {
          page: 2,
          size: 50,
          sortBy: "priority",
          direction: "ASC",
          filters: { status: "OPEN", priority: "HIGH" },
        },
        DEFAULTS,
      ),
    ).toBe("page=2&size=50&sortBy=priority&direction=ASC&status=OPEN&priority=HIGH");
  });

  it("round-trips through parse", () => {
    const state: TableState = {
      page: 4,
      size: 20,
      sortBy: "updatedAt",
      direction: "ASC",
      filters: { status: "IN_PROGRESS", keyword: "vpn" },
    };

    expect(parseTableState(serializeTableState(state, DEFAULTS), DEFAULTS)).toEqual(
      state,
    );
  });
});

describe("useTableState", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.search = "?page=2&status=OPEN";
  });

  it("navigates with the next page while preserving filters", () => {
    const { result } = renderHook(() => useTableState(DEFAULTS));

    act(() => result.current.setPage(3));

    expect(mocks.replace).toHaveBeenCalledWith(
      "/manager/tickets?page=3&status=OPEN",
      { scroll: false },
    );
  });

  it("resets to page 1 when the page size or a filter changes", () => {
    const { result } = renderHook(() => useTableState(DEFAULTS));

    act(() => result.current.setSize(50));
    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/manager/tickets?size=50&status=OPEN",
      { scroll: false },
    );

    act(() => result.current.setFilter("priority", "HIGH"));
    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/manager/tickets?size=50&status=OPEN&priority=HIGH",
      { scroll: false },
    );
  });

  it("removes filters and clears all filters", () => {
    mocks.search = "?page=2&status=OPEN&priority=HIGH";
    const { result } = renderHook(() => useTableState(DEFAULTS));

    act(() => result.current.setFilter("status", null));
    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/manager/tickets?priority=HIGH",
      { scroll: false },
    );

    act(() => result.current.clearFilters());
    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/manager/tickets",
      { scroll: false },
    );
  });

  it("composes rapid consecutive filter changes before the URL updates", () => {
    const { result } = renderHook(() => useTableState(DEFAULTS));

    act(() => {
      result.current.setFilter("priority", "HIGH");
      result.current.setFilter("status", "IN_PROGRESS");
      result.current.setFilters({
        createdFrom: "2026-12-01",
        createdTo: "2026-12-18",
      });
    });

    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/manager/tickets?status=IN_PROGRESS&priority=HIGH&createdFrom=2026-12-01&createdTo=2026-12-18",
      { scroll: false },
    );
  });

  it("updates multiple filters atomically, removes empty values and resets to page 1", () => {
    mocks.search = "?page=3&status=OPEN&priority=HIGH&subject=vpn";
    const { result } = renderHook(() => useTableState(DEFAULTS));

    act(() =>
      result.current.setFilters({
        createdFrom: "2026-12-01",
        createdTo: "2026-12-18",
        priority: null,
        subject: "",
      }),
    );

    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/manager/tickets?status=OPEN&createdFrom=2026-12-01&createdTo=2026-12-18",
      { scroll: false },
    );
  });

  it("toggles direction for the active sort column and starts new columns ascending", () => {
    mocks.search = "?sortBy=priority&direction=ASC";
    const { result } = renderHook(() => useTableState(DEFAULTS));

    act(() => result.current.setSort("priority"));
    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/manager/tickets?sortBy=priority",
      { scroll: false },
    );

    act(() => result.current.setSort("createdAt"));
    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/manager/tickets?direction=ASC",
      { scroll: false },
    );
  });
});
