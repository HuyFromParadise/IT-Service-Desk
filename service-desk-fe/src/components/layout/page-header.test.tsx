import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageHeader } from "./page-header";

describe("PageHeader", () => {
  it("renders the title, description and actions slot", () => {
    render(
      <PageHeader
        title="All Users"
        description="Manage accounts and role assignments."
        actions={<button type="button">Create user</button>}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "All Users" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Manage accounts and role assignments."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create user" }),
    ).toBeInTheDocument();
  });

  it("renders breadcrumbs with the current page marked and other crumbs as links", () => {
    render(
      <PageHeader
        title="All Users"
        breadcrumbs={[
          { label: "Dashboard", href: "/admin/dashboard" },
          { label: "User Management" },
          { label: "All Users" },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Page breadcrumb" });
    expect(nav).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Dashboard" }),
    ).toHaveAttribute("href", "/admin/dashboard");
    expect(within(nav).getByText("User Management")).toBeInTheDocument();
    expect(within(nav).getByText("All Users")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("omits the breadcrumb navigation when no crumbs are provided", () => {
    render(<PageHeader title="Dashboard" />);

    expect(
      screen.queryByRole("navigation", { name: "Page breadcrumb" }),
    ).not.toBeInTheDocument();
  });
});
