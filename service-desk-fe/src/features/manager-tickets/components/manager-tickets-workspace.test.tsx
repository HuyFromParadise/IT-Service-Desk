import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ManagerTicketsWorkspace } from "./manager-tickets-workspace";

const nav = vi.hoisted(() => ({ search: "" }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock("./manager-department-tickets", () => ({
  ManagerDepartmentTickets: () => <div data-testid="department-list" />,
}));

vi.mock("./manager-ticket-detail", () => ({
  ManagerTicketDetail: ({ ticketId }: { ticketId: number }) => (
    <div data-testid="ticket-detail">Ticket {ticketId}</div>
  ),
}));

describe("ManagerTicketsWorkspace", () => {
  beforeEach(() => {
    nav.search = "";
  });

  it("renders the department ticket list by default", () => {
    render(<ManagerTicketsWorkspace />);
    expect(screen.getByTestId("department-list")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-detail")).not.toBeInTheDocument();
  });

  it("switches to the manager detail view when ticket is present", () => {
    nav.search = "?ticket=12&section=history";
    render(<ManagerTicketsWorkspace />);
    expect(screen.getByTestId("ticket-detail")).toHaveTextContent("Ticket 12");
    expect(screen.queryByTestId("department-list")).not.toBeInTheDocument();
  });

  it("ignores invalid ticket ids", () => {
    nav.search = "?ticket=abc";
    render(<ManagerTicketsWorkspace />);
    expect(screen.getByTestId("department-list")).toBeInTheDocument();
  });
});
