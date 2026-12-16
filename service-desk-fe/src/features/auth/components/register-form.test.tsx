import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RegisterForm } from "./register-form";

const mocks = vi.hoisted(() => ({
  register: vi.fn(),
}));

vi.mock("../api", () => ({
  register: mocks.register,
}));

const LABELS = {
  fullName: "Full name",
  email: "Email",
  password: "Password",
  confirmPassword: "Confirm password",
} as const;

async function fillForm(
  user: ReturnType<typeof userEvent.setup>,
  overrides: Partial<Record<keyof typeof LABELS, string>> = {},
) {
  const values = {
    fullName: "Nguyen Van A",
    email: "a@company.com",
    password: "Passw0rd!",
    confirmPassword: "Passw0rd!",
    ...overrides,
  };
  for (const [field, label] of Object.entries(LABELS)) {
    const input = screen.getByLabelText(label);
    await user.clear(input);
    const value = values[field as keyof typeof LABELS];
    if (value) await user.type(input, value);
  }
}

describe("RegisterForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks submission when passwords do not match", async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    await fillForm(user, { confirmPassword: "Different1" });
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it("submits the registration without the confirmation field and shows a success panel", async () => {
    const user = userEvent.setup();
    mocks.register.mockResolvedValueOnce({ id: 1, fullName: "Nguyen Van A" });
    render(<RegisterForm />);

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() =>
      expect(mocks.register).toHaveBeenCalledWith({
        fullName: "Nguyen Van A",
        email: "a@company.com",
        password: "Passw0rd!",
        confirmPassword: "Passw0rd!",
      }),
    );
    expect(await screen.findByText("Account created")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("shows backend field errors next to the matching input", async () => {
    const user = userEvent.setup();
    mocks.register.mockRejectedValueOnce({
      status: 400,
      message: "Validation failed",
      fieldErrors: { email: "Email is already in use" },
    });
    render(<RegisterForm />);

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Validation failed");
    expect(await screen.findByText("Email is already in use")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  });
});
