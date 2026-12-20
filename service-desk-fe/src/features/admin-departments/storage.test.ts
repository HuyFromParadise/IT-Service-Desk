import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_DEPARTMENT_PREFERENCES,
  readDepartmentPreferences,
  writeDepartmentPreferences,
} from "./storage";

describe("department preference storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("returns empty preferences when nothing is stored", () => {
    expect(readDepartmentPreferences()).toEqual(EMPTY_DEPARTMENT_PREFERENCES);
  });

  it("round-trips code and status overrides", () => {
    expect(
      writeDepartmentPreferences({
        codes: { "1": "ENG-CUSTOM" },
        statuses: { "1": "INACTIVE" },
      }),
    ).toBe(true);

    expect(readDepartmentPreferences()).toEqual({
      codes: { "1": "ENG-CUSTOM" },
      statuses: { "1": "INACTIVE" },
    });
  });

  it("ignores malformed JSON and invalid values", () => {
    window.localStorage.setItem("servicedesk.admin-departments.codes.v1", "{");
    window.localStorage.setItem(
      "servicedesk.admin-departments.statuses.v1",
      JSON.stringify({ "1": "PAUSED", "2": "INACTIVE" }),
    );

    expect(readDepartmentPreferences()).toEqual({
      codes: {},
      statuses: { "2": "INACTIVE" },
    });
  });

  it("reports a write failure instead of throwing", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });

    expect(
      writeDepartmentPreferences({
        codes: {},
        statuses: { "1": "INACTIVE" },
      }),
    ).toBe(false);
  });

  it("rolls back the codes key when the statuses write fails", () => {
    window.localStorage.setItem(
      "servicedesk.admin-departments.codes.v1",
      JSON.stringify({ "1": "ENG" }),
    );
    const originalSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === "servicedesk.admin-departments.statuses.v1") {
        throw new Error("quota exceeded");
      }
      originalSetItem.call(this, key, value);
    });

    expect(
      writeDepartmentPreferences({
        codes: { "1": "NEW" },
        statuses: { "1": "INACTIVE" },
      }),
    ).toBe(false);
    expect(
      window.localStorage.getItem("servicedesk.admin-departments.codes.v1"),
    ).toBe(JSON.stringify({ "1": "ENG" }));
    expect(
      window.localStorage.getItem("servicedesk.admin-departments.statuses.v1"),
    ).toBeNull();
  });
});
