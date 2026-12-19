import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  SLA_STATUSES,
  SLA_STATUS_META,
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  TICKET_STATUSES,
  TICKET_STATUS_META,
} from "@/constants/ticket";
import { PriorityBadge, SlaBadge, StatusBadge } from "./badges";

describe("StatusBadge", () => {
  it.each(TICKET_STATUSES)("renders the label, tone and icon for %s", (status) => {
    const meta = TICKET_STATUS_META[status];
    const { container } = render(<StatusBadge status={status} />);

    const badge = screen.getByText(meta.label);
    expect(badge).toHaveAttribute("data-tone", meta.tone);
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("can hide the icon while keeping the text label", () => {
    const { container } = render(
      <StatusBadge status="IN_PROGRESS" showIcon={false} />,
    );

    expect(screen.getByText("In Progress")).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeInTheDocument();
  });
});

describe("PriorityBadge", () => {
  it.each(TICKET_PRIORITIES)("renders the label, tone and icon for %s", (priority) => {
    const meta = TICKET_PRIORITY_META[priority];
    const { container } = render(<PriorityBadge priority={priority} />);

    const badge = screen.getByText(meta.label);
    expect(badge).toHaveAttribute("data-tone", meta.tone);
    expect(container.querySelector("svg")).toBeInTheDocument();
  });
});

describe("SlaBadge", () => {
  it.each(SLA_STATUSES)("renders the label, tone and icon for %s", (status) => {
    const meta = SLA_STATUS_META[status];
    const { container } = render(<SlaBadge status={status} />);

    const badge = screen.getByText(meta.label);
    expect(badge).toHaveAttribute("data-tone", meta.tone);
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it.each([
    ["MET", "Met", "green"],
    ["N/A", "N/A", "gray"],
  ] as const)(
    "renders the backend-only %s SLA status",
    (status, label, tone) => {
      const { container } = render(<SlaBadge status={status} />);

      const badge = screen.getByText(label);
      expect(badge).toHaveAttribute("data-tone", tone);
      expect(container.querySelector("svg")).toBeInTheDocument();
    },
  );

  it("falls back instead of crashing for an unexpected status value", () => {
    render(<SlaBadge status={"PENDING" as never} />);
    expect(screen.getByText("PENDING")).toBeInTheDocument();
  });
});
