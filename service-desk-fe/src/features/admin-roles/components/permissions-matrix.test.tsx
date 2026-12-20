import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { API_ROLES } from "@/types/api";
import { PERMISSION_GROUPS, ROLE_DESCRIPTIONS, buildRoleRows } from "../model";
import { PermissionsMatrix } from "./permissions-matrix";

describe("PermissionsMatrix", () => {
  it("renders every permission group and role", () => {
    render(<PermissionsMatrix />);

    const table = screen.getByRole("table", { name: "permission matrix" });
    const rows = buildRoleRows([]);

    for (const role of rows) {
      expect(
        within(table).getByRole("columnheader", { name: role.label }),
      ).toBeInTheDocument();
    }

    for (const group of PERMISSION_GROUPS) {
      const row = within(table).getByText(group.label).closest("tr");
      expect(row).not.toBeNull();
    }

    expect(screen.getAllByText("Administrator").length).toBeGreaterThan(0);
    expect(API_ROLES).toHaveLength(5);
    expect(Object.keys(ROLE_DESCRIPTIONS)).toHaveLength(API_ROLES.length);

    const headers = Array.from(table.querySelectorAll("thead th"));
    const adminIndex = headers.findIndex(
      (header) => header.textContent?.trim() === "Administrator",
    );
    const employeeIndex = headers.findIndex(
      (header) => header.textContent?.trim() === "Employee",
    );
    expect(adminIndex).toBeGreaterThan(0);
    expect(employeeIndex).toBeGreaterThan(0);

    const systemSettingsRow = within(table)
      .getByText("System Settings")
      .closest("tr") as HTMLElement;
    const cells = within(systemSettingsRow).getAllByRole("cell");
    expect(
      within(cells[adminIndex]).getByText("Granted"),
    ).toBeInTheDocument();
    expect(
      within(cells[employeeIndex]).getByText("Not granted"),
    ).toBeInTheDocument();
  });
});
