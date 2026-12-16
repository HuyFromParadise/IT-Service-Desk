import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./login-form";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
    refresh: mocks.refresh,
  }),
}));

vi.mock("../api", () => ({
  login: mocks.login,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const AUTH_RESPONSE = {
  accessToken: "access-token",
  refreshToken: "refresh-token",
  tokenType: "Bearer",
  expiresIn: 900,
};

async function fillValidCredentials(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Email"), "  User@Example.com ");
  await user.type(screen.getByLabelText("Password"), "secret123");
}

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks submission and shows inline errors when fields are empty", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("shows a field error for a malformed email without calling the API", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("Enter a valid email address"),
    ).toBeInTheDocument();
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("submits trimmed credentials and navigates after a successful login", async () => {
    const user = userEvent.setup();
    mocks.login.mockResolvedValueOnce(AUTH_RESPONSE);
    render(<LoginForm />);

    await fillValidCredentials(user);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(mocks.login).toHaveBeenCalledWith({
        email: "User@Example.com",
        password: "secret123",
        rememberMe: false,
      }),
    );
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/"));
  });

  it("announces authentication errors in an alert and stays on the page", async () => {
    const user = userEvent.setup();
    mocks.login.mockRejectedValueOnce({
      status: 401,
      message: "Invalid email or password",
      fieldErrors: {},
    });
    render(<LoginForm />);

    await fillValidCredentials(user);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid email or password");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("disables the submit button while the request is pending", async () => {
    const user = userEvent.setup();
    let resolveLogin!: (value: typeof AUTH_RESPONSE) => void;
    mocks.login.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLogin = resolve;
      }),
    );
    render(<LoginForm />);

    await fillValidCredentials(user);
    const submit = screen.getByRole("button", { name: "Sign in" });
    await user.click(submit);

    await waitFor(() => expect(submit).toBeDisabled());
    expect(submit).toHaveTextContent("Signing in");

    resolveLogin(AUTH_RESPONSE);
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/"));
  });

  it("toggles password visibility with an accessible button", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
  });
});
