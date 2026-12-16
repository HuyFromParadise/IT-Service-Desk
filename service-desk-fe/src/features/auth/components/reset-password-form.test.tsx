import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResetPasswordForm } from "./reset-password-form";

const mocks = vi.hoisted(() => ({
  resetPassword: vi.fn(),
}));

vi.mock("../api", () => ({
  resetPassword: mocks.resetPassword,
}));

describe("ResetPasswordForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks submission when the passwords do not match", async () => {
    const user = userEvent.setup();
    render(<ResetPasswordForm />);

    await user.type(screen.getByLabelText("New password"), "NewPassw0rd");
    await user.type(screen.getByLabelText("Confirm password"), "Different1");
    await user.click(screen.getByRole("button", { name: "Reset password" }));

    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    expect(mocks.resetPassword).not.toHaveBeenCalled();
  });

  it("submits matching strong passwords and shows a success panel", async () => {
    const user = userEvent.setup();
    mocks.resetPassword.mockResolvedValueOnce(undefined);
    render(<ResetPasswordForm />);

    await user.type(screen.getByLabelText("New password"), "NewPassw0rd");
    await user.type(screen.getByLabelText("Confirm password"), "NewPassw0rd");
    await user.click(screen.getByRole("button", { name: "Reset password" }));

    await waitFor(() =>
      expect(mocks.resetPassword).toHaveBeenCalledWith({
        password: "NewPassw0rd",
        confirmPassword: "NewPassw0rd",
      }),
    );
    expect(await screen.findByText("Password reset")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("announces server failures in an alert", async () => {
    const user = userEvent.setup();
    mocks.resetPassword.mockRejectedValueOnce({
      status: 400,
      message: "This reset link has expired",
      fieldErrors: {},
    });
    render(<ResetPasswordForm />);

    await user.type(screen.getByLabelText("New password"), "NewPassw0rd");
    await user.type(screen.getByLabelText("Confirm password"), "NewPassw0rd");
    await user.click(screen.getByRole("button", { name: "Reset password" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This reset link has expired");
  });
});
