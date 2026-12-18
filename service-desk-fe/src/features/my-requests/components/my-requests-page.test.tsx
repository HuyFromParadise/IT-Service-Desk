import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MyRequestsPage } from "./my-requests-page";

const navigation = vi.hoisted(() => ({
  search: "",
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

vi.mock("./my-requests-view", () => ({
  MyRequestsView: () => <div data-testid="requests-list" />,
}));

vi.mock(
  "@/features/ticket-detail/components/employee-ticket-detail",
  () => ({
    EmployeeTicketDetail: ({ ticketId }: { ticketId: number }) => (
      <div data-testid="ticket-detail">Ticket {ticketId}</div>
    ),
  }),
);

describe("MyRequestsPage", () => {
  beforeEach(() => {
    navigation.search = "";
  });

  it("renders the list on the plain my-requests route", () => {
    render(<MyRequestsPage />);
    expect(screen.getByTestId("requests-list")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-detail")).not.toBeInTheDocument();
  });

  it("renders the employee ticket detail when a valid ticket param is present", () => {
    navigation.search = "?ticket=11&action=comment";
    render(<MyRequestsPage />);
    expect(screen.getByTestId("ticket-detail")).toHaveTextContent("Ticket 11");
    expect(screen.queryByTestId("requests-list")).not.toBeInTheDocument();
  });

  it("falls back to the list for invalid ticket ids", () => {
    navigation.search = "?ticket=abc";
    render(<MyRequestsPage />);
    expect(screen.getByTestId("requests-list")).toBeInTheDocument();
    expect(screen.queryByTestId("ticket-detail")).not.toBeInTheDocument();
  });
});
