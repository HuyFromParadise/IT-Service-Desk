import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDepartmentPreferences } from "./use-department-preferences";
import {
  DEPARTMENT_CODES_STORAGE_KEY,
  DEPARTMENT_STATUSES_STORAGE_KEY,
} from "./storage";

describe("useDepartmentPreferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("propagates a saved override to every mounted instance", () => {
    const first = renderHook(() => useDepartmentPreferences());
    const second = renderHook(() => useDepartmentPreferences());

    expect(first.result.current.preferences).toEqual({
      codes: {},
      statuses: {},
    });

    act(() => {
      expect(
        first.result.current.savePreferences({
          codes: { "1": "ENG" },
          statuses: { "1": "INACTIVE" },
        }),
      ).toBe(true);
    });

    const expected = { codes: { "1": "ENG" }, statuses: { "1": "INACTIVE" } };
    expect(first.result.current.preferences).toEqual(expected);
    expect(second.result.current.preferences).toEqual(expected);
  });

  it("does not update state or storage when a save fails", () => {
    const { result } = renderHook(() => useDepartmentPreferences());
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });

    act(() => {
      expect(
        result.current.savePreferences({
          codes: { "1": "ENG" },
          statuses: {},
        }),
      ).toBe(false);
    });

    expect(result.current.preferences).toEqual({ codes: {}, statuses: {} });
    expect(window.localStorage.getItem(DEPARTMENT_CODES_STORAGE_KEY)).toBeNull();
    expect(
      window.localStorage.getItem(DEPARTMENT_STATUSES_STORAGE_KEY),
    ).toBeNull();
  });

  it("picks up an external storage update", () => {
    const { result } = renderHook(() => useDepartmentPreferences());

    act(() => {
      window.localStorage.setItem(
        DEPARTMENT_CODES_STORAGE_KEY,
        JSON.stringify({ "2": "FIN" }),
      );
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: DEPARTMENT_CODES_STORAGE_KEY,
        }),
      );
    });

    expect(result.current.preferences.codes).toEqual({ "2": "FIN" });
  });
});
