import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentTicketsWorkspace } from "./agent-tickets-workspace";

const nav = vi.hoisted(() => ({
  search: "",
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock("./agent-my-tickets-view", () => ({
  AgentMyTicketsView: () => <div data-testid="assigned-list" />,
}));

vi.mock("./agent-ticket-detail", () => ({
  AgentTicketDetail: ({ ticketId }: { ticketId: number }) => (
    <div data-testid="ticket-detail">Ticket {ticketId}</div>
  ),
}));

describe("AgentTicketsWorkspace", () => {
  beforeEach(() => {
    nav.search = "";
  });

  it("renders the assigned list on the plain route", () => {
    render(<AgentTicketsWorkspace />);
    expect(screen.getByTestId("assigned-list")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-detail")).not.toBeInTheDocument();
  });

  it("renders the detail when a valid ticket param is present", () => {
    nav.search = "?status=OPEN&ticket=12";
    render(<AgentTicketsWorkspace />);
    expect(screen.getByTestId("ticket-detail")).toHaveTextContent(
      "Ticket 12",
    );
    expect(screen.queryByTestId("assigned-list")).not.toBeInTheDocument();
  });

  it("falls back to the list for invalid ticket ids", () => {
    nav.search = "?ticket=abc";
    render(<AgentTicketsWorkspace />);
    expect(screen.getByTestId("assigned-list")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-detail")).not.toBeInTheDocument();
  });
});
