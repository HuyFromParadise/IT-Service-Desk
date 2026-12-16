import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForgotPasswordForm } from "./forgot-password-form";

const mocks = vi.hoisted(() => ({
  forgotPassword: vi.fn(),
}));

vi.mock("../api", () => ({
  forgotPassword: mocks.forgotPassword,
}));

describe("ForgotPasswordForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects an invalid email without calling the API", async () => {
    const user = userEvent.setup();
    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    expect(
      await screen.findByText("Enter a valid email address"),
    ).toBeInTheDocument();
    expect(mocks.forgotPassword).not.toHaveBeenCalled();
  });

  it("shows a neutral success panel after submitting a valid email", async () => {
    const user = userEvent.setup();
    mocks.forgotPassword.mockResolvedValueOnce(undefined);
    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText("Email"), "user@company.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    await waitFor(() =>
      expect(mocks.forgotPassword).toHaveBeenCalledWith("user@company.com"),
    );
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
  });

  it("announces request failures in an alert", async () => {
    const user = userEvent.setup();
    mocks.forgotPassword.mockRejectedValueOnce({
      status: 500,
      message: "Unable to send reset link right now",
      fieldErrors: {},
    });
    render(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText("Email"), "user@company.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to send reset link right now");
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });
});
