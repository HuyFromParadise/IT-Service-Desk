"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { DepartmentResponse } from "@/types/api";
import { createCategory, updateCategory } from "../api";
import { invalidateCategoryCaches } from "../cache";
import {
  DEFAULT_CATEGORY_FORM_VALUES,
  mapCategoryServerError,
  toCategoryPayload,
  validateCategoryForm,
  type CategoryFormField,
  type CategoryFormValues,
  type CategoryRow,
} from "../model";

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

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: CategoryRow | null;
  categories: readonly CategoryRow[];
  departments: readonly DepartmentResponse[];
}

export function CategoryFormDialog({
  open,
  onOpenChange,
  category,
  categories,
  departments,
}: CategoryFormDialogProps) {
  const queryClient = useQueryClient();
  const editingId = category?.id;
  const [values, setValues] = React.useState<CategoryFormValues>(() =>
    category
      ? {
          name: category.name,
          description: category.description ?? "",
          defaultDepartmentId:
            category.defaultDepartmentId !== null
              ? String(category.defaultDepartmentId)
              : "",
          status: category.active ? "ACTIVE" : "INACTIVE",
        }
      : DEFAULT_CATEGORY_FORM_VALUES,
  );
  const [submitted, setSubmitted] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = React.useState<
    Partial<Record<CategoryFormField, string>>
  >({});

  const sortedDepartments = React.useMemo(
    () =>
      [...departments].sort(
        (left, right) =>
          left.name.localeCompare(right.name, undefined, {
            sensitivity: "base",
          }) || left.id - right.id,
      ),
    [departments],
  );

  const mutation = useMutation({
    mutationFn: (formValues: CategoryFormValues) => {
      const payload = toCategoryPayload(formValues);
      return category
        ? updateCategory(category.id, payload)
        : createCategory(payload);
    },
    onSuccess: () => {
      invalidateCategoryCaches(queryClient);
      toast.success(category ? "Category updated" : "Category created");
      onOpenChange(false);
    },
    onError: (error) => {
      const mapped = mapCategoryServerError(error);
      setServerFieldErrors(mapped.fieldErrors);
      setServerError(
        Object.keys(mapped.fieldErrors).length > 0 ? null : mapped.message,
      );
      toast.error(mapped.message);
    },
  });

  const clientErrors = submitted
    ? validateCategoryForm(values, { existing: categories, editingId })
    : {};
  const errors: Partial<Record<CategoryFormField, string>> = {
    ...clientErrors,
    ...serverFieldErrors,
  };

  const update = <Key extends CategoryFormField>(
    key: Key,
    value: CategoryFormValues[Key],
  ) => {
    setServerError(null);
    setServerFieldErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
    setValues((previous) => ({ ...previous, [key]: value }));
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setSubmitted(true);
    const nextErrors = validateCategoryForm(values, {
      existing: categories,
      editingId,
    });
    if (Object.keys(nextErrors).length > 0) return;
    mutation.mutate(values);
  };

  const pending = mutation.isPending;
  const title = category ? "Edit Category" : "Create Category";
  const willDeactivate = Boolean(category?.active) && values.status === "INACTIVE";
  const referencingTickets = category?.ticketCount ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {category
              ? "Update the category name, description, default department or status."
              : "Create a category employees can choose when raising a ticket."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {serverError ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {serverError}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="category-name">Category Name</Label>
            <Input
              id="category-name"
              value={values.name}
              disabled={pending}
              aria-invalid={errors.name ? "true" : undefined}
              aria-describedby={errors.name ? "category-name-error" : undefined}
              onChange={(event) => update("name", event.target.value)}
            />
            <FieldError id="category-name-error" message={errors.name} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="category-description">Description</Label>
            <Textarea
              id="category-description"
              value={values.description}
              disabled={pending}
              aria-invalid={errors.description ? "true" : undefined}
              aria-describedby={
                errors.description ? "category-description-error" : undefined
              }
              onChange={(event) => update("description", event.target.value)}
            />
            <FieldError
              id="category-description-error"
              message={errors.description}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="category-default-department">
                Default Department
              </Label>
              <select
                id="category-default-department"
                value={values.defaultDepartmentId}
                disabled={pending}
                aria-invalid={
                  errors.defaultDepartmentId ? "true" : undefined
                }
                aria-describedby={
                  errors.defaultDepartmentId
                    ? "category-default-department-error"
                    : undefined
                }
                onChange={(event) =>
                  update("defaultDepartmentId", event.target.value)
                }
                className={SELECT_CLASS}
              >
                <option value="">No default department</option>
                {sortedDepartments.map((department) => (
                  <option key={department.id} value={String(department.id)}>
                    {department.name}
                  </option>
                ))}
              </select>
              <FieldError
                id="category-default-department-error"
                message={errors.defaultDepartmentId}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="category-status">Status</Label>
              <select
                id="category-status"
                value={values.status}
                disabled={pending}
                aria-invalid={errors.status ? "true" : undefined}
                aria-describedby={
                  errors.status ? "category-status-error" : undefined
                }
                onChange={(event) =>
                  update(
                    "status",
                    event.target.value as CategoryFormValues["status"],
                  )
                }
                className={SELECT_CLASS}
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
              <FieldError id="category-status-error" message={errors.status} />
            </div>
          </div>

          {willDeactivate ? (
            <div
              role="status"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
            >
              {referencingTickets > 0
                ? `${referencingTickets} ticket${
                    referencingTickets === 1 ? "" : "s"
                  } reference this category. Deactivating preserves those historical tickets and their category, but hides it from new ticket forms.`
                : "Deactivating hides this category from new ticket forms. Existing tickets are unchanged."}
            </div>
          ) : null}

          <p className="text-xs text-muted-foreground">
            Inactive categories are hidden from new ticket forms but historical
            tickets keep their category. The default department helps route new
            tickets when one is selected.
          </p>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              <Save aria-hidden="true" />
              {pending
                ? "Saving..."
                : category
                  ? "Save Category"
                  : "Create Category"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
