import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmationDialog } from "./confirmation-dialog";

const baseProps = {
  open: true,
  onOpenChange: vi.fn(),
  title: "Delete ticket?",
  description: "This permanently removes the ticket and its history.",
  onConfirm: vi.fn(),
};

describe("ConfirmationDialog", () => {
  it("renders an accessible dialog with title and description", async () => {
    render(<ConfirmationDialog {...baseProps} />);

    expect(
      await screen.findByRole("dialog", { name: "Delete ticket?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This permanently removes the ticket and its history."),
    ).toBeInTheDocument();
  });

  it("confirms and closes through the callbacks", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ConfirmationDialog
        {...baseProps}
        onConfirm={onConfirm}
        onOpenChange={onOpenChange}
        confirmLabel="Delete"
      />,
    );

    await user.click(await screen.findByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("cancels without confirming", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ConfirmationDialog
        {...baseProps}
        onConfirm={onConfirm}
        onOpenChange={onOpenChange}
      />,
    );

    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("uses the destructive style for dangerous actions", async () => {
    render(
      <ConfirmationDialog
        {...baseProps}
        destructive
        confirmLabel="Delete"
      />,
    );

    expect(
      await screen.findByRole("button", { name: "Delete" }),
    ).toHaveAttribute("data-variant", "destructive");
  });

  it("disables both actions while pending", async () => {
    render(
      <ConfirmationDialog
        {...baseProps}
        loading
        confirmLabel="Deleting…"
      />,
    );

    expect(
      await screen.findByRole("button", { name: "Deleting…" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});
