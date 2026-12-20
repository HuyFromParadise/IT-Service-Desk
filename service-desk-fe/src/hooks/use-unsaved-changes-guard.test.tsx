import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmationDialog } from "@/components/shared";
import { useUnsavedChangesGuard } from "./use-unsaved-changes-guard";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

function Harness({ dirty }: { dirty: boolean }) {
  const guard = useUnsavedChangesGuard(dirty);
  return (
    <div>
      <a href="/admin/audit-logs">Audit logs</a>
      <a href="https://example.com/" target="_blank" rel="noreferrer">
        External
      </a>
      <a href="#section">Same page</a>
      <ConfirmationDialog
        open={guard.pendingHref !== null}
        onOpenChange={(open) => {
          if (!open) guard.stay();
        }}
        title="Leave without saving?"
        description="Unsaved changes will be lost."
        confirmLabel="Leave page"
        cancelLabel="Stay on page"
        onConfirm={guard.leave}
      />
      <output data-testid="pending">{guard.pendingHref ?? ""}</output>
    </div>
  );
}

describe("useUnsavedChangesGuard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does nothing when the form is clean", () => {
    render(<Harness dirty={false} />);

    const beforeUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(false);
  });

  it("blocks beforeunload while dirty", () => {
    render(<Harness dirty />);

    const beforeUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(true);
  });

  it("asks before following an internal link and navigates on confirm", async () => {
    const user = userEvent.setup();
    render(<Harness dirty />);

    const link = screen.getByRole("link", { name: "Audit logs" });
    await user.click(link);

    expect(screen.getByTestId("pending")).toHaveTextContent(
      "/admin/audit-logs",
    );
    expect(
      await screen.findByRole("dialog", { name: "Leave without saving?" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Stay on page" }));
    expect(screen.getByTestId("pending")).toHaveTextContent("");
    expect(mocks.push).not.toHaveBeenCalled();

    await user.click(link);
    await user.click(
      await screen.findByRole("button", { name: "Leave page" }),
    );
    expect(mocks.push).toHaveBeenCalledWith("/admin/audit-logs");
  });

  it("ignores external and same-page links", () => {
    render(<Harness dirty />);

    const external = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    screen.getByRole("link", { name: "External" }).dispatchEvent(external);
    expect(external.defaultPrevented).toBe(false);

    const samePage = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    screen.getByRole("link", { name: "Same page" }).dispatchEvent(samePage);
    expect(samePage.defaultPrevented).toBe(false);
    expect(screen.getByTestId("pending")).toHaveTextContent("");
  });
});
