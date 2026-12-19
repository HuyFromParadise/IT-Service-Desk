import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ManagerAgentsWorkspace } from "./manager-agents-workspace";

const nav = vi.hoisted(() => ({ search: "" }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock("./manager-agents-directory", () => ({
  ManagerAgentsDirectory: () => <div data-testid="agent-directory" />,
}));

vi.mock("./agent-detail", () => ({
  AgentDetail: ({ agentId }: { agentId: number }) => (
    <div data-testid="agent-detail">Agent {agentId}</div>
  ),
}));

describe("ManagerAgentsWorkspace", () => {
  beforeEach(() => {
    nav.search = "";
  });

  it("renders the agent directory by default", () => {
    render(<ManagerAgentsWorkspace />);
    expect(screen.getByTestId("agent-directory")).toBeInTheDocument();
    expect(screen.queryByTestId("agent-detail")).not.toBeInTheDocument();
  });

  it("switches to the agent detail view when agent is present", () => {
    nav.search = "?agent=12";
    render(<ManagerAgentsWorkspace />);
    expect(screen.getByTestId("agent-detail")).toHaveTextContent("Agent 12");
    expect(screen.queryByTestId("agent-directory")).not.toBeInTheDocument();
  });

  it("ignores invalid agent ids", () => {
    nav.search = "?agent=abc";
    render(<ManagerAgentsWorkspace />);
    expect(screen.getByTestId("agent-directory")).toBeInTheDocument();
  });
});
