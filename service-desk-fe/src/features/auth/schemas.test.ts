import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./schemas";

function messages(result: {
  success: boolean;
  error?: { issues: { message: string; path: PropertyKey[] }[] };
}): { path: string; message: string }[] {
  if (result.success || !result.error) return [];
  return result.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

describe("loginSchema", () => {
  it("accepts a valid email and any non-empty password", () => {
    const result = loginSchema.safeParse({
      email: "  User@Example.com ",
      password: "secret",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("User@Example.com");
      expect(result.data.rememberMe).toBe(false);
    }
  });

  it("requires an email in a valid format", () => {
    expect(messages(loginSchema.safeParse({ email: "", password: "x" }))).toEqual([
      { path: "email", message: "Email is required" },
    ]);
    expect(
      messages(loginSchema.safeParse({ email: "not-an-email", password: "x" })),
    ).toEqual([{ path: "email", message: "Enter a valid email address" }]);
  });

  it("requires a password", () => {
    expect(
      messages(loginSchema.safeParse({ email: "a@b.com", password: "" })),
    ).toEqual([{ path: "password", message: "Password is required" }]);
  });
});

describe("registerSchema", () => {
  const valid = {
    fullName: "Nguyen Van A",
    email: "a@company.com",
    password: "Passw0rd!",
    confirmPassword: "Passw0rd!",
  };

  it("accepts a valid registration", () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects mismatched confirmation", () => {
    expect(
      messages(
        registerSchema.safeParse({ ...valid, confirmPassword: "Different1" }),
      ),
    ).toEqual([{ path: "confirmPassword", message: "Passwords do not match" }]);
  });

  it("enforces password strength rules", () => {
    expect(
      messages(
        registerSchema.safeParse({
          ...valid,
          password: "short1",
          confirmPassword: "short1",
        }),
      ),
    ).toContainEqual({
      path: "password",
      message: "Password must be at least 8 characters",
    });

    expect(
      messages(
        registerSchema.safeParse({
          ...valid,
          password: "allletters",
          confirmPassword: "allletters",
        }),
      ),
    ).toContainEqual({
      path: "password",
      message: "Password must include a number",
    });

    expect(
      messages(
        registerSchema.safeParse({
          ...valid,
          password: "12345678",
          confirmPassword: "12345678",
        }),
      ),
    ).toContainEqual({
      path: "password",
      message: "Password must include a letter",
    });
  });

  it("requires a full name and a valid email", () => {
    expect(messages(registerSchema.safeParse({ ...valid, fullName: " " }))).toEqual(
      [{ path: "fullName", message: "Full name is required" }],
    );
    expect(messages(registerSchema.safeParse({ ...valid, email: "bad" }))).toEqual(
      [{ path: "email", message: "Enter a valid email address" }],
    );
  });
});

describe("forgotPasswordSchema", () => {
  it("requires a valid email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "a@b.com" }).success).toBe(true);
    expect(
      messages(forgotPasswordSchema.safeParse({ email: "nope" })),
    ).toEqual([{ path: "email", message: "Enter a valid email address" }]);
  });
});

describe("resetPasswordSchema", () => {
  it("requires matching strong passwords", () => {
    expect(
      resetPasswordSchema.safeParse({
        password: "NewPassw0rd",
        confirmPassword: "NewPassw0rd",
      }).success,
    ).toBe(true);

    expect(
      messages(
        resetPasswordSchema.safeParse({
          password: "NewPassw0rd",
          confirmPassword: "Mismatch1",
        }),
      ),
    ).toEqual([{ path: "confirmPassword", message: "Passwords do not match" }]);
  });
});
