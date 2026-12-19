"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Info,
  UserPlus,
} from "lucide-react";
import {
  ErrorState,
  LoadingState,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { ApiRole } from "@/types/api";
import { createAdminUser, getDepartments } from "../api";
import { invalidateUserCaches } from "../cache";
import {
  DEFAULT_CREATE_USER_VALUES,
  USER_ROLE_OPTIONS,
  toCreateUserPayload,
  validateCreateUserForm,
  type CreateUserFormValues,
} from "../model";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  return toApiError(error).message;
}

function FieldError({
  id,
  message,
}: {
  id: string;
  message: string | undefined;
}) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

export function CreateUserForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [values, setValues] = React.useState<CreateUserFormValues>(
    DEFAULT_CREATE_USER_VALUES,
  );
  const [submitted, setSubmitted] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: ({ signal }) => getDepartments({ signal }),
  });

  const createMutation = useMutation({
    mutationFn: (payload: Parameters<typeof createAdminUser>[0]) =>
      createAdminUser(payload),
    onSuccess: (user) => {
      invalidateUserCaches(queryClient);
      toast.success("User created");
      router.push(`/admin/users/${user.id}`);
    },
    onError: (error) => {
      const message = getErrorMessage(error);
      setServerError(message);
      toast.error(message);
    },
  });

  const errors = submitted ? validateCreateUserForm(values) : {};

  const update = <Key extends keyof CreateUserFormValues>(
    key: Key,
    value: CreateUserFormValues[Key],
  ) => {
    setServerError(null);
    setValues((previous) => ({ ...previous, [key]: value }));
  };

  const toggleRole = (role: ApiRole, checked: boolean) => {
    setServerError(null);
    setValues((previous) => ({
      ...previous,
      roles: checked
        ? [...new Set([...previous.roles, role])]
        : previous.roles.filter((item) => item !== role),
    }));
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setSubmitted(true);
    const nextErrors = validateCreateUserForm(values);
    if (Object.keys(nextErrors).length > 0) return;
    createMutation.mutate(toCreateUserPayload(values));
  };

  const pending = createMutation.isPending;

  if (departmentsQuery.isError) {
    return (
      <div className="min-w-0 space-y-6">
        <Link
          href="/admin/users"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to users
        </Link>
        <ErrorState
          title="Could not load departments"
          description={getErrorMessage(departmentsQuery.error)}
          onRetry={() => void departmentsQuery.refetch()}
        />
      </div>
    );
  }

  if (departmentsQuery.isPending) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Create User</h1>
        <LoadingState label="Loading user form" rows={6} />
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href="/admin/users"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to users
        </Link>
      </div>

      <header className="min-w-0 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Create User</h1>
        <p className="text-sm text-muted-foreground">
          Add a new user account and assign roles and department.
        </p>
      </header>

      <Card className="max-w-3xl min-w-0">
        <CardHeader>
          <CardTitle>Account Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {serverError ? (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {serverError}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="create-user-full-name">Full Name</Label>
                <Input
                  id="create-user-full-name"
                  autoComplete="name"
                  value={values.fullName}
                  disabled={pending}
                  aria-invalid={errors.fullName ? "true" : undefined}
                  aria-describedby={
                    errors.fullName ? "create-user-full-name-error" : undefined
                  }
                  onChange={(event) => update("fullName", event.target.value)}
                />
                <FieldError
                  id="create-user-full-name-error"
                  message={errors.fullName}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="create-user-email">Email</Label>
                <Input
                  id="create-user-email"
                  type="email"
                  autoComplete="email"
                  value={values.email}
                  disabled={pending}
                  aria-invalid={errors.email ? "true" : undefined}
                  aria-describedby={
                    errors.email ? "create-user-email-error" : undefined
                  }
                  onChange={(event) => update("email", event.target.value)}
                />
                <FieldError
                  id="create-user-email-error"
                  message={errors.email}
                />
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Invitation Method</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
                  <input
                    type="radio"
                    name="invitation-method"
                    value="temporary-password"
                    aria-label="Temporary password"
                    checked={values.invitationMethod === "temporary-password"}
                    disabled={pending}
                    onChange={() => update("invitationMethod", "temporary-password")}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-medium">Temporary password</span>
                    <span className="text-xs text-muted-foreground">
                      Create the account now and share the password securely.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2 rounded-lg border p-3 text-sm opacity-60">
                  <input
                    type="radio"
                    name="invitation-method"
                    value="email-invite"
                    aria-label="Email invitation"
                    checked={values.invitationMethod === "email-invite"}
                    disabled
                    readOnly
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-medium">Email invitation</span>
                    <span className="text-xs text-muted-foreground">
                      Not available yet — set a temporary password instead.
                    </span>
                  </span>
                </label>
              </div>
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                Email invitations are not supported by the backend yet.
              </p>
              <FieldError
                id="create-user-invitation-error"
                message={errors.invitationMethod}
              />
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="create-user-password">Password</Label>
                <Input
                  id="create-user-password"
                  type="password"
                  autoComplete="new-password"
                  value={values.password}
                  disabled={pending}
                  aria-invalid={errors.password ? "true" : undefined}
                  aria-describedby={
                    errors.password
                      ? "create-user-password-hint create-user-password-error"
                      : "create-user-password-hint"
                  }
                  onChange={(event) => update("password", event.target.value)}
                />
                <p
                  id="create-user-password-hint"
                  className="text-xs text-muted-foreground"
                >
                  At least 8 characters.
                </p>
                <FieldError
                  id="create-user-password-error"
                  message={errors.password}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="create-user-confirm-password">
                  Confirm Password
                </Label>
                <Input
                  id="create-user-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={values.confirmPassword}
                  disabled={pending}
                  aria-invalid={errors.confirmPassword ? "true" : undefined}
                  aria-describedby={
                    errors.confirmPassword
                      ? "create-user-confirm-password-error"
                      : undefined
                  }
                  onChange={(event) =>
                    update("confirmPassword", event.target.value)
                  }
                />
                <FieldError
                  id="create-user-confirm-password-error"
                  message={errors.confirmPassword}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-user-department">Department</Label>
              <select
                id="create-user-department"
                value={values.departmentId}
                disabled={pending}
                aria-invalid={errors.departmentId ? "true" : undefined}
                aria-describedby={
                  errors.departmentId
                    ? "create-user-department-error"
                    : undefined
                }
                onChange={(event) =>
                  update("departmentId", event.target.value)
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="">No department</option>
                {(departmentsQuery.data ?? []).map((department) => (
                  <option key={department.id} value={String(department.id)}>
                    {department.name}
                  </option>
                ))}
              </select>
              <FieldError
                id="create-user-department-error"
                message={errors.departmentId}
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Roles</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {USER_ROLE_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={values.roles.includes(option.value)}
                      disabled={pending}
                      onChange={(event) =>
                        toggleRole(option.value, event.target.checked)
                      }
                    />
                    {option.label}
                  </label>
                ))}
              </div>
              <FieldError id="create-user-roles-error" message={errors.roles} />
            </fieldset>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
              <Link
                href="/admin/users"
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  pending && "pointer-events-none opacity-50",
                )}
                aria-disabled={pending}
              >
                Cancel
              </Link>
              <Button type="submit" disabled={pending}>
                <UserPlus aria-hidden="true" />
                {pending ? "Creating..." : "Create User"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
