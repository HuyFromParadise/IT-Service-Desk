"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { SortDirection } from "@/types/api";

export interface TableState {
  /** 1-based page number for display and API adapters. */
  page: number;
  size: number;
  sortBy: string | null;
  direction: SortDirection;
  filters: Record<string, string>;
}

export interface TableDefaults {
  page?: number;
  size?: number;
  sortBy?: string | null;
  direction?: SortDirection;
  /** Restrict which non-reserved query params are treated as filters. */
  filterKeys?: readonly string[];
}

const RESERVED_PARAMS = new Set(["page", "size", "sortBy", "direction"]);

function safePositiveInteger(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return Math.floor(parsed);
}

/**
 * Pure query-string parser so table state can be tested without a router and
 * reused by server components when needed.
 */
export function parseTableState(
  search: string | URLSearchParams,
  defaults: TableDefaults = {},
): TableState {
  const params =
    typeof search === "string" ? new URLSearchParams(search) : search;
  const allowedKeys = defaults.filterKeys
    ? new Set(defaults.filterKeys)
    : null;

  const filters: Record<string, string> = {};
  params.forEach((value, key) => {
    if (RESERVED_PARAMS.has(key)) return;
    if (allowedKeys && !allowedKeys.has(key)) return;
    if (value.trim() === "") return;
    filters[key] = value;
  });

  const directionParam = params.get("direction")?.toUpperCase();
  const direction: SortDirection =
    directionParam === "ASC" || directionParam === "DESC"
      ? directionParam
      : (defaults.direction ?? "DESC");

  return {
    page: safePositiveInteger(params.get("page")) ?? defaults.page ?? 1,
    size: safePositiveInteger(params.get("size")) ?? defaults.size ?? 10,
    sortBy: params.get("sortBy") || defaults.sortBy || null,
    direction,
    filters,
  };
}

/** Serialize table state, omitting values that match the defaults. */
export function serializeTableState(
  state: TableState,
  defaults: TableDefaults = {},
): string {
  const params = new URLSearchParams();

  if (state.page !== (defaults.page ?? 1)) {
    params.set("page", String(state.page));
  }
  if (state.size !== (defaults.size ?? 10)) {
    params.set("size", String(state.size));
  }
  if (state.sortBy && state.sortBy !== (defaults.sortBy ?? null)) {
    params.set("sortBy", state.sortBy);
  }
  if (state.direction !== (defaults.direction ?? "DESC")) {
    params.set("direction", state.direction);
  }

  for (const [key, value] of Object.entries(state.filters)) {
    if (value) params.set(key, value);
  }

  return params.toString();
}

export interface UseTableStateResult extends TableState {
  setPage: (page: number) => void;
  setSize: (size: number) => void;
  setSort: (sortBy: string) => void;
  setFilter: (key: string, value: string | null | undefined) => void;
  setFilters: (
    updates: Record<string, string | null | undefined>,
  ) => void;
  clearFilters: () => void;
}

/**
 * Table state backed by the URL so browser back/forward and deep links keep
 * page, size, sort and filters intact.
 */
export function useTableState(defaults: TableDefaults = {}): UseTableStateResult {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  const defaultPage = defaults.page ?? 1;
  const defaultSize = defaults.size ?? 10;
  const defaultSortBy = defaults.sortBy ?? null;
  const defaultDirection = defaults.direction ?? "DESC";
  const filterKeys = defaults.filterKeys?.join(",") ?? "";

  const state = React.useMemo(
    () =>
      parseTableState(search, {
        page: defaultPage,
        size: defaultSize,
        sortBy: defaultSortBy,
        direction: defaultDirection,
        filterKeys: filterKeys ? filterKeys.split(",") : undefined,
      }),
    [search, defaultPage, defaultSize, defaultSortBy, defaultDirection, filterKeys],
  );

  const stateRef = React.useRef(state);
  React.useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const navigate = React.useCallback(
    (next: TableState) => {
      // Keep the latest state synchronously so rapid consecutive updates
      // compose instead of overwriting each other with a stale URL snapshot.
      stateRef.current = next;
      const query = serializeTableState(next, {
        page: defaultPage,
        size: defaultSize,
        sortBy: defaultSortBy,
        direction: defaultDirection,
      });
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [router, pathname, defaultPage, defaultSize, defaultSortBy, defaultDirection],
  );

  const setPage = React.useCallback(
    (page: number) =>
      navigate({
        ...stateRef.current,
        page: Math.max(1, Math.floor(page)),
      }),
    [navigate],
  );

  const setSize = React.useCallback(
    (size: number) => navigate({ ...stateRef.current, size, page: 1 }),
    [navigate],
  );

  const setSort = React.useCallback(
    (sortBy: string) => {
      const current = stateRef.current;
      const nextDirection: SortDirection =
        current.sortBy === sortBy
          ? current.direction === "ASC"
            ? "DESC"
            : "ASC"
          : "ASC";
      navigate({ ...current, sortBy, direction: nextDirection, page: 1 });
    },
    [navigate],
  );

  const setFilters = React.useCallback(
    (updates: Record<string, string | null | undefined>) => {
      const current = stateRef.current;
      const filters = { ...current.filters };
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === undefined || value === "") {
          delete filters[key];
        } else {
          filters[key] = value;
        }
      }
      navigate({ ...current, filters, page: 1 });
    },
    [navigate],
  );

  const setFilter = React.useCallback(
    (key: string, value: string | null | undefined) => {
      setFilters({ [key]: value });
    },
    [setFilters],
  );

  const clearFilters = React.useCallback(
    () => navigate({ ...stateRef.current, filters: {}, page: 1 }),
    [navigate],
  );

  return {
    ...state,
    setPage,
    setSize,
    setSort,
    setFilter,
    setFilters,
    clearFilters,
  };
}
