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
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
} from "@/constants/ticket";
import type { SlaPolicyResponse } from "@/types/api";
import { createSlaPolicy, updateSlaPolicy } from "../api";
import { invalidateSlaCaches } from "../cache";
import {
  DEFAULT_SLA_POLICY_FORM_VALUES,
  SLA_FIXED_POLICY_DEFAULTS,
  formatDurationPreview,
  mapSlaPolicyServerError,
  parseDuration,
  toSlaPolicyFormValues,
  toSlaPolicyPayload,
  validateSlaPolicyForm,
  type SlaPolicyFormField,
  type SlaPolicyFormValues,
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

function DurationPreview({ id, value }: { id: string; value: string }) {
  if (!value.trim()) return null;
  const parsed = parseDuration(value);
  if (parsed.minutes === null) return null;
  return (
    <p
      id={id}
      className="text-xs text-muted-foreground"
      data-testid="duration-preview"
    >
      {formatDurationPreview(parsed.minutes)}
    </p>
  );
}

interface SlaPolicyFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  policy: SlaPolicyResponse | null;
  policies: readonly SlaPolicyResponse[];
}

export function SlaPolicyFormDialog({
  open,
  onOpenChange,
  policy,
  policies,
}: SlaPolicyFormDialogProps) {
  const queryClient = useQueryClient();
  const editingId = policy?.id;
  const [values, setValues] = React.useState<SlaPolicyFormValues>(() =>
    policy ? toSlaPolicyFormValues(policy) : DEFAULT_SLA_POLICY_FORM_VALUES,
  );
  const [submitted, setSubmitted] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = React.useState<
    Partial<Record<SlaPolicyFormField, string>>
  >({});

  const mutation = useMutation({
    mutationFn: (formValues: SlaPolicyFormValues) => {
      const payload = toSlaPolicyPayload(formValues);
      return policy
        ? updateSlaPolicy(policy.id, payload)
        : createSlaPolicy(payload);
    },
    onSuccess: () => {
      invalidateSlaCaches(queryClient);
      toast.success(policy ? "SLA policy updated" : "SLA policy created");
      onOpenChange(false);
    },
    onError: (error) => {
      const mapped = mapSlaPolicyServerError(error);
      setServerFieldErrors(mapped.fieldErrors);
      setServerError(
        Object.keys(mapped.fieldErrors).length > 0 ? null : mapped.message,
      );
      toast.error(mapped.message);
    },
  });

  const clientErrors = submitted
    ? validateSlaPolicyForm(values, { existing: policies, editingId })
    : {};
  const errors: Partial<Record<SlaPolicyFormField, string>> = {
    ...clientErrors,
    ...serverFieldErrors,
  };

  const update = <Key extends SlaPolicyFormField>(
    key: Key,
    value: SlaPolicyFormValues[Key],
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
    const nextErrors = validateSlaPolicyForm(values, {
      existing: policies,
      editingId,
    });
    if (Object.keys(nextErrors).length > 0) return;
    mutation.mutate(values);
  };

  const pending = mutation.isPending;
  const title = policy ? "Edit SLA Policy" : "Create SLA Policy";
  const firstResponsePreviewId =
    parseDuration(values.firstResponse).minutes !== null
      ? "sla-policy-first-response-preview"
      : null;
  const resolutionPreviewId =
    parseDuration(values.resolution).minutes !== null
      ? "sla-policy-resolution-preview"
      : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && pending) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {policy
              ? "Update the policy name, priority, response targets or status."
              : "Define response and resolution targets for one ticket priority."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="max-h-[70vh] space-y-4 overflow-y-auto pr-1"
        >
          {serverError ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {serverError}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="sla-policy-name">Policy Name</Label>
            <Input
              id="sla-policy-name"
              value={values.name}
              disabled={pending}
              aria-invalid={errors.name ? "true" : undefined}
              aria-describedby={errors.name ? "sla-policy-name-error" : undefined}
              onChange={(event) => update("name", event.target.value)}
            />
            <FieldError id="sla-policy-name-error" message={errors.name} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sla-policy-priority">Priority</Label>
              <select
                id="sla-policy-priority"
                value={values.priority}
                disabled={pending}
                aria-invalid={errors.priority ? "true" : undefined}
                aria-describedby={
                  errors.priority ? "sla-policy-priority-error" : undefined
                }
                onChange={(event) =>
                  update(
                    "priority",
                    event.target.value as SlaPolicyFormValues["priority"],
                  )
                }
                className={SELECT_CLASS}
              >
                {TICKET_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {TICKET_PRIORITY_META[priority].label}
                  </option>
                ))}
              </select>
              <FieldError
                id="sla-policy-priority-error"
                message={errors.priority}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="sla-policy-status">Status</Label>
              <select
                id="sla-policy-status"
                value={values.active}
                disabled={pending}
                aria-invalid={errors.active ? "true" : undefined}
                aria-describedby={
                  errors.active ? "sla-policy-status-error" : undefined
                }
                onChange={(event) =>
                  update(
                    "active",
                    event.target.value as SlaPolicyFormValues["active"],
                  )
                }
                className={SELECT_CLASS}
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
              <FieldError id="sla-policy-status-error" message={errors.active} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sla-policy-first-response">
                First Response Time
              </Label>
              <Input
                id="sla-policy-first-response"
                placeholder="e.g. 30m or 1h"
                value={values.firstResponse}
                disabled={pending}
                aria-invalid={errors.firstResponse ? "true" : undefined}
                aria-describedby={
                  [
                    errors.firstResponse
                      ? "sla-policy-first-response-error"
                      : null,
                    firstResponsePreviewId,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                onChange={(event) =>
                  update("firstResponse", event.target.value)
                }
              />
              <DurationPreview
                id="sla-policy-first-response-preview"
                value={values.firstResponse}
              />
              <FieldError
                id="sla-policy-first-response-error"
                message={errors.firstResponse}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="sla-policy-resolution">Resolution Time</Label>
              <Input
                id="sla-policy-resolution"
                placeholder="e.g. 4h or 1d 4h"
                value={values.resolution}
                disabled={pending}
                aria-invalid={errors.resolution ? "true" : undefined}
                aria-describedby={
                  [
                    errors.resolution
                      ? "sla-policy-resolution-error"
                      : null,
                    resolutionPreviewId,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                onChange={(event) => update("resolution", event.target.value)}
              />
              <DurationPreview
                id="sla-policy-resolution-preview"
                value={values.resolution}
              />
              <FieldError
                id="sla-policy-resolution-error"
                message={errors.resolution}
              />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Durations accept minutes (m), hours (h) and days (d), e.g. 4h, 90m
            or 1d 4h. Resolution time must be at least the first response time.
            Each priority can have only one policy.
          </p>

          <fieldset className="space-y-2 rounded-lg border bg-muted/30 p-3">
            <legend className="px-1 text-xs font-medium text-muted-foreground">
              Fixed backend calendar reference (read-only, not persisted)
            </legend>
            <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)]">
              <dt className="text-muted-foreground">Description</dt>
              <dd>{SLA_FIXED_POLICY_DEFAULTS.descriptionNote}</dd>
              <dt className="text-muted-foreground">Calendar Type</dt>
              <dd>{SLA_FIXED_POLICY_DEFAULTS.calendarType}</dd>
              <dt className="text-muted-foreground">Business Hours</dt>
              <dd>{SLA_FIXED_POLICY_DEFAULTS.businessHours}</dd>
              <dt className="text-muted-foreground">Working Days</dt>
              <dd>{SLA_FIXED_POLICY_DEFAULTS.workingDays}</dd>
              <dt className="text-muted-foreground">Holiday Calendar</dt>
              <dd>{SLA_FIXED_POLICY_DEFAULTS.holidayCalendar}</dd>
              <dt className="text-muted-foreground">Priority Override</dt>
              <dd>{SLA_FIXED_POLICY_DEFAULTS.criticalOverride}</dd>
            </dl>
            <p className="text-xs text-muted-foreground">
              The backend SLA deadline calculator uses these fixed values. They
              are shown for reference only and are not persisted per policy
              until backend fields exist.
            </p>
          </fieldset>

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
                : policy
                  ? "Save Changes"
                  : "Create Policy"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
