import { render, screen } from "@testing-library/react";
import { useQueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { QueryProvider } from "./query-provider";

function Probe() {
  const client = useQueryClient();
  const staleTime = client.getDefaultOptions().queries?.staleTime;
  return (
    <span data-testid="default-stale-time">
      {typeof staleTime === "number" ? staleTime : "unset"}
    </span>
  );
}

describe("QueryProvider", () => {
  it("provides the shared query client configuration", () => {
    render(
      <QueryProvider>
        <Probe />
      </QueryProvider>,
    );

    expect(screen.getByTestId("default-stale-time")).toHaveTextContent("30000");
  });
});
