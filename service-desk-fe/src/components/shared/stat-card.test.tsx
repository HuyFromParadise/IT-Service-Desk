import { render, screen } from "@testing-library/react";
import { Ticket } from "lucide-react";
import { describe, expect, it } from "vitest";
import { StatCard } from "./stat-card";

describe("StatCard", () => {
  it("renders the metric, icon and trend", () => {
    render(
      <StatCard
        title="Open Tickets"
        value={42}
        icon={Ticket}
        trend={{ value: "+12%", label: "vs last week", direction: "up", positive: true }}
      />,
    );

    expect(screen.getByText("Open Tickets")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("+12%")).toBeInTheDocument();
    expect(screen.getByText("vs last week")).toBeInTheDocument();
  });

  it("renders a skeleton instead of the value while loading", () => {
    render(<StatCard title="Open Tickets" value={42} loading />);

    expect(screen.getByText("Open Tickets")).toBeInTheDocument();
    expect(screen.queryByText("42")).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading Open Tickets" })).toBeInTheDocument();
  });

  it("renders supporting content when provided", () => {
    render(
      <StatCard
        title="Critical"
        value={3}
        footer={<a href="/tickets?priority=CRITICAL">View critical tickets</a>}
      />,
    );

    expect(
      screen.getByRole("link", { name: "View critical tickets" }),
    ).toBeInTheDocument();
  });
});
