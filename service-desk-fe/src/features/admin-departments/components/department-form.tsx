"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Info, Save } from "lucide-react";
import { ErrorState, LoadingState } from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { UserDetailResponse } from "@/types/api";
import { getAdminUsers, updateAdminUser } from "@/features/admin-users/api";
import {
  createDepartment,
  getDepartments,
  updateDepartment,
} from "../api";
import { invalidateDepartmentCaches } from "../cache";
import {
  DEFAULT_DEPARTMENT_FORM_VALUES,
  buildDepartmentRows,
  deriveDepartmentCode,
  mapDepartmentServerError,
  normalizeDepartmentCode,
  toDepartmentPayload,
  validateDepartmentForm,
  type DepartmentFormField,
  type DepartmentFormValues,
  type DepartmentRow,
} from "../model";
import { useDepartmentPreferences } from "../use-department-preferences";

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

interface DepartmentFormContentProps {
  editing: DepartmentRow | null;
  existing: readonly DepartmentRow[];
  users: readonly UserDetailResponse[];
  usersError: string | null;
  onRetryUsers: () => void;
}

function DepartmentFormContent({
  editing,
  existing,
  users,
  usersError,
  onRetryUsers,
}: DepartmentFormContentProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { preferences, savePreferences } = useDepartmentPreferences();
  const editingId = editing?.id;
  const defaultManagerId = editing?.managers[0]
    ? String(editing.managers[0].id)
    : "";
  const [values, setValues] = React.useState<DepartmentFormValues>(() =>
    editing
      ? {
          name: editing.name,
          code: editing.code,
          description: editing.description ?? "",
          managerId: defaultManagerId,
          status: editing.status,
        }
      : DEFAULT_DEPARTMENT_FORM_VALUES,
  );
  const [managerTouched, setManagerTouched] = React.useState(false);
  const [codeTouched, setCodeTouched] = React.useState(Boolean(editing));
  const [submitted, setSubmitted] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = React.useState<
    Partial<Record<DepartmentFormField, string>>
  >({});

  const managerUsers = React.useMemo(
    () =>
      users
        .filter((user) => user.roles.includes("ROLE_MANAGER"))
        .sort(
          (left, right) =>
            left.fullName.localeCompare(right.fullName, undefined, {
              sensitivity: "base",
            }) || left.id - right.id,
        ),
    [users],
  );

  const mutation = useMutation({
    mutationFn: async (formValues: DepartmentFormValues) => {
      const payload = toDepartmentPayload(formValues);
      const department = editing
        ? await updateDepartment(editing.id, payload)
        : await createDepartment(payload);

      let managerWarning: string | null = null;
      const manager =
        formValues.managerId === ""
          ? undefined
          : managerUsers.find(
              (user) => user.id === Number(formValues.managerId),
            );
      if (manager && manager.departmentId !== department.id) {
        try {
          await updateAdminUser(manager.id, {
            fullName: manager.fullName,
            email: manager.email,
            departmentId: department.id,
          });
        } catch (error) {
          managerWarning = `Department saved, but manager assignment failed: ${getErrorMessage(error)}`;
        }
      }

      return { department, managerWarning, formValues };
    },
    onSuccess: ({ department, managerWarning, formValues }) => {
      const nextPreferences = {
        codes: { ...preferences.codes },
        statuses: { ...preferences.statuses },
      };
      const code = normalizeDepartmentCode(formValues.code);
      if (code === deriveDepartmentCode(department.name)) {
        delete nextPreferences.codes[String(department.id)];
      } else {
        nextPreferences.codes[String(department.id)] = code;
      }
      if (formValues.status === "ACTIVE") {
        delete nextPreferences.statuses[String(department.id)];
      } else {
        nextPreferences.statuses[String(department.id)] = formValues.status;
      }
      if (!savePreferences(nextPreferences)) {
        toast.error(
          "Department saved on the server, but the browser-only code/status could not be stored.",
        );
      }

      invalidateDepartmentCaches(queryClient);
      if (managerWarning) {
        toast.error(managerWarning);
      } else {
        toast.success(editing ? "Department updated" : "Department created");
      }
      router.push(`/admin/departments/${department.id}`);
    },
    onError: (error) => {
      const mapped = mapDepartmentServerError(error);
      setServerFieldErrors(mapped.fieldErrors);
      setServerError(
        Object.keys(mapped.fieldErrors).length > 0 ? null : mapped.message,
      );
      toast.error(mapped.message);
    },
  });

  // If the manager directory loads after the form mounted (e.g. retry after an
  // error), adopt the department's existing manager until the user changes it.
  const effectiveValues: DepartmentFormValues = managerTouched
    ? values
    : { ...values, managerId: defaultManagerId };
  const clientErrors = submitted
    ? validateDepartmentForm(effectiveValues, { existing, editingId })
    : {};
  const errors: Partial<Record<DepartmentFormField, string>> = {
    ...clientErrors,
    ...serverFieldErrors,
  };

  const update = <Key extends DepartmentFormField>(
    key: Key,
    value: DepartmentFormValues[Key],
  ) => {
    setServerError(null);
    setServerFieldErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
    setValues((previous) => {
      if (key === "name" && !editing && !codeTouched) {
        return {
          ...previous,
          name: value as string,
          code: deriveDepartmentCode(value as string),
        };
      }
      if (key === "code") {
        return {
          ...previous,
          code: normalizeDepartmentCode(value as string),
        };
      }
      return { ...previous, [key]: value };
    });
    if (key === "code") setCodeTouched(true);
    if (key === "managerId") setManagerTouched(true);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setSubmitted(true);
    const nextErrors = validateDepartmentForm(effectiveValues, {
      existing,
      editingId,
    });
    if (Object.keys(nextErrors).length > 0) return;
    mutation.mutate(effectiveValues);
  };

  const pending = mutation.isPending;
  const title = editing ? "Edit Department" : "Create Department";

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href={
            editing ? `/admin/departments/${editing.id}` : "/admin/departments"
          }
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          {editing ? "Back to department" : "Back to departments"}
        </Link>
      </div>

      <header className="min-w-0 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {editing
            ? "Update the department name, description, manager or local status."
            : "Create a department and optionally assign its manager."}
        </p>
      </header>

      <Card className="max-w-3xl min-w-0">
        <CardHeader>
          <CardTitle>Department Details</CardTitle>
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
                <Label htmlFor="department-name">Department Name</Label>
                <Input
                  id="department-name"
                  value={values.name}
                  disabled={pending}
                  aria-invalid={errors.name ? "true" : undefined}
                  aria-describedby={
                    errors.name ? "department-name-error" : undefined
                  }
                  onChange={(event) => update("name", event.target.value)}
                />
                <FieldError id="department-name-error" message={errors.name} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="department-code">Department Code</Label>
                <Input
                  id="department-code"
                  value={values.code}
                  disabled={pending}
                  aria-invalid={errors.code ? "true" : undefined}
                  aria-describedby={
                    errors.code
                      ? "department-code-hint department-code-error"
                      : "department-code-hint"
                  }
                  onChange={(event) => update("code", event.target.value)}
                />
                <p
                  id="department-code-hint"
                  className="text-xs text-muted-foreground"
                >
                  Derived from the name by default. Stored in this browser only
                  until the backend supports a code field.
                </p>
                <FieldError id="department-code-error" message={errors.code} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="department-description">Description</Label>
              <Textarea
                id="department-description"
                value={values.description}
                disabled={pending}
                aria-invalid={errors.description ? "true" : undefined}
                aria-describedby={
                  errors.description
                    ? "department-description-error"
                    : undefined
                }
                onChange={(event) =>
                  update("description", event.target.value)
                }
              />
              <FieldError
                id="department-description-error"
                message={errors.description}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="department-manager">Department Manager</Label>
                <select
                  id="department-manager"
                  value={effectiveValues.managerId}
                  disabled={pending || Boolean(usersError)}
                  aria-invalid={errors.managerId ? "true" : undefined}
                  aria-describedby={
                    errors.managerId
                      ? "department-manager-error"
                      : "department-manager-hint"
                  }
                  onChange={(event) =>
                    update("managerId", event.target.value)
                  }
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="">No manager</option>
                  {managerUsers.map((manager) => (
                    <option key={manager.id} value={String(manager.id)}>
                      {manager.fullName}
                      {manager.status !== "ACTIVE" ? " (inactive)" : ""}
                    </option>
                  ))}
                </select>
                <p
                  id="department-manager-hint"
                  className="text-xs text-muted-foreground"
                >
                  Selecting a manager assigns that user to this department
                  through their user account. Existing managers stay assigned.
                </p>
                {usersError ? (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    <span>Could not load managers. {usersError}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onRetryUsers}
                    >
                      Retry managers
                    </Button>
                  </div>
                ) : null}
                <FieldError
                  id="department-manager-error"
                  message={errors.managerId}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="department-status">Status</Label>
                <select
                  id="department-status"
                  value={values.status}
                  disabled={pending}
                  onChange={(event) =>
                    update(
                      "status",
                      event.target.value as DepartmentFormValues["status"],
                    )
                  }
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
                <p className="text-xs text-muted-foreground">
                  Stored in this browser only; the backend has no department
                  status field yet.
                </p>
              </div>
            </div>

            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              Department name and description are persisted by the backend. Code,
              status and manager selection use frontend gap workarounds.
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
              <Link
                href={
                  editing
                    ? `/admin/departments/${editing.id}`
                    : "/admin/departments"
                }
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  pending && "pointer-events-none opacity-50",
                )}
                aria-disabled={pending}
              >
                Cancel
              </Link>
              <Button type="submit" disabled={pending}>
                <Save aria-hidden="true" />
                {pending
                  ? "Saving..."
                  : editing
                    ? "Save Department"
                    : "Create Department"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export function DepartmentForm({
  departmentId,
}: {
  departmentId?: number;
}) {
  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: ({ signal }) => getDepartments({ signal }),
  });
  const usersQuery = useQuery({
    queryKey: ["admin-users", "all"],
    queryFn: ({ signal }) => getAdminUsers({ signal }),
  });
  const { preferences, ready } = useDepartmentPreferences();

  const rows = buildDepartmentRows(
    departmentsQuery.data ?? [],
    usersQuery.data ?? [],
    [],
    preferences,
  );
  const editing = departmentId
    ? rows.find((row) => row.id === departmentId)
    : undefined;

  if (departmentsQuery.isError) {
    return (
      <div className="min-w-0 space-y-6">
        <Link
          href="/admin/departments"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to departments
        </Link>
        <ErrorState
          title="Could not load departments"
          description={getErrorMessage(departmentsQuery.error)}
          onRetry={() => void departmentsQuery.refetch()}
        />
      </div>
    );
  }

  if (
    departmentsQuery.isPending ||
    usersQuery.isPending ||
    !ready
  ) {
    return (
      <div className="min-w-0 space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          {departmentId ? "Edit Department" : "Create Department"}
        </h1>
        <LoadingState label="Loading department form" rows={6} />
      </div>
    );
  }

  if (departmentId && !editing) {
    return (
      <div className="min-w-0 space-y-6">
        <Link
          href="/admin/departments"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to departments
        </Link>
        <ErrorState
          title="Department not found"
          description="The department may have been deleted or the link is invalid."
        />
      </div>
    );
  }

  return (
    <DepartmentFormContent
      key={editing ? `edit-${editing.id}` : "create"}
      editing={editing ?? null}
      existing={rows}
      users={usersQuery.data ?? []}
      usersError={
        usersQuery.isError ? getErrorMessage(usersQuery.error) : null
      }
      onRetryUsers={() => void usersQuery.refetch()}
    />
  );
}
