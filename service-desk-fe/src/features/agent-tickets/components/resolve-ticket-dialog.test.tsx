import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ResolveTicketDialog } from "./resolve-ticket-dialog";

function renderDialog(
  props: Partial<React.ComponentProps<typeof ResolveTicketDialog>> = {},
) {
  const onConfirm = vi.fn().mockResolvedValue(undefined);
  const onOpenChange = vi.fn();
  const view = render(
    <ResolveTicketDialog
      open
      onOpenChange={onOpenChange}
      onConfirm={onConfirm}
      ticketNumber="SD-1012"
      {...props}
    />,
  );
  return { ...view, onConfirm, onOpenChange };
}

describe("ResolveTicketDialog", () => {
  it("blocks an empty summary with an inline error", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm Resolution" }),
    );

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Resolution summary is required.",
    );
    expect(
      within(dialog).getByLabelText(/Resolution Summary/),
    ).toHaveAttribute("aria-invalid", "true");
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("submits summary, details, root cause and attachments", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    const dialog = screen.getByRole("dialog");
    await user.type(
      within(dialog).getByLabelText(/Resolution Summary/),
      "Reconnected VPN client",
    );
    await user.type(
      within(dialog).getByLabelText(/Resolution Details/),
      "Reset the adapter and reissued the profile.",
    );
    await user.type(
      within(dialog).getByLabelText(/Root Cause/),
      "Stale network profile",
    );
    const file = new File(["png"], "fix-proof.png", { type: "image/png" });
    await user.upload(within(dialog).getByLabelText("Upload files"), file);

    await user.click(
      within(dialog).getByRole("button", { name: "Confirm Resolution" }),
    );

    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({
        summary: "Reconnected VPN client",
        details: "Reset the adapter and reissued the profile.",
        rootCause: "Stale network profile",
        attachments: [file],
      }),
    );
  });

  it("submits with only the required summary", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog();

    const dialog = screen.getByRole("dialog");
    await user.type(
      within(dialog).getByLabelText(/Resolution Summary/),
      "  Reconnected VPN client  ",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm Resolution" }),
    );

    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith({
        summary: "Reconnected VPN client",
        details: "",
        rootCause: "",
        attachments: [],
      }),
    );
  });

  it("disables controls while the resolution is pending", () => {
    renderDialog({ pending: true });

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText(/Resolution Summary/)).toBeDisabled();
    expect(within(dialog).getByLabelText(/Resolution Details/)).toBeDisabled();
    expect(within(dialog).getByLabelText(/Root Cause/)).toBeDisabled();
    expect(within(dialog).getByLabelText("Upload files")).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Resolving..." }),
    ).toBeDisabled();
  });

  it("shows the backend error and keeps the form open when confirming fails", async () => {
    const user = userEvent.setup();
    const onConfirm = vi
      .fn()
      .mockRejectedValue(new Error("A resolution note is required"));
    renderDialog({ onConfirm });

    const dialog = screen.getByRole("dialog");
    await user.type(
      within(dialog).getByLabelText(/Resolution Summary/),
      "Reconnected VPN client",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm Resolution" }),
    );

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "A resolution note is required",
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(
      within(dialog).getByLabelText(/Resolution Summary/),
    ).toHaveValue("Reconnected VPN client");
  });
});
