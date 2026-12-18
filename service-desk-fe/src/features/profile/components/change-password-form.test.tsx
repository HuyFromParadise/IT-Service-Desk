import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordForm } from "./change-password-form";

const mocks = vi.hoisted(() => ({
  changePassword: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  changePassword: mocks.changePassword,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

function renderForm() {
  return render(<ChangePasswordForm />);
}

describe("ChangePasswordForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.changePassword.mockResolvedValue(undefined);
  });

  it("blocks a mismatched confirmation with an inline error", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText("Current password"), "OldPassword1");
    await user.type(screen.getByLabelText("New password"), "NewPassword2");
    await user.type(
      screen.getByLabelText("Confirm new password"),
      "DifferentPassword3",
    );
    await user.click(screen.getByRole("button", { name: "Update password" }));

    expect(
      await screen.findByText("Passwords do not match"),
    ).toBeInTheDocument();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it("shows inline validation for a weak new password", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText("Current password"), "OldPassword1");
    await user.type(screen.getByLabelText("New password"), "short");
    await user.type(screen.getByLabelText("Confirm new password"), "short");
    await user.click(screen.getByRole("button", { name: "Update password" }));

    expect(
      await screen.findByText("Password must be at least 8 characters"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("New password")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it("submits a valid change and confirms success", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText("Current password"), "OldPassword1");
    await user.type(screen.getByLabelText("New password"), "NewPassword2");
    await user.type(
      screen.getByLabelText("Confirm new password"),
      "NewPassword2",
    );
    await user.click(screen.getByRole("button", { name: "Update password" }));

    await waitFor(() =>
      expect(mocks.changePassword).toHaveBeenCalledWith({
        currentPassword: "OldPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2",
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Password updated",
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Password updated");
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.getByLabelText("New password")).toHaveValue("");
  });

  it("shows an API error inline and keeps the entered values", async () => {
    const user = userEvent.setup();
    mocks.changePassword.mockRejectedValueOnce(
      new Error("Current password is incorrect"),
    );
    renderForm();

    await user.type(screen.getByLabelText("Current password"), "WrongPassword1");
    await user.type(screen.getByLabelText("New password"), "NewPassword2");
    await user.type(
      screen.getByLabelText("Confirm new password"),
      "NewPassword2",
    );
    await user.click(screen.getByRole("button", { name: "Update password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Current password is incorrect",
    );
    expect(screen.getByLabelText("Current password")).toHaveValue(
      "WrongPassword1",
    );
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Current password is incorrect",
    );
  });
});
