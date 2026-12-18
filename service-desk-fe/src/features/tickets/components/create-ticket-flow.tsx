"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleQuestionMark,
  Save,
  Send,
} from "lucide-react";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import {
  FileUploader,
  PriorityBadge,
  StatusBadge,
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
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type TicketPriority,
} from "@/constants/ticket";
import { formatDate } from "@/lib/format";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { TicketResponse } from "@/types/api";
import { createTicket, getCategories, uploadTicketAttachment } from "../api";
import {
  clearTicketDraft,
  loadTicketDraft,
  saveTicketDraft,
  type TicketDraft,
} from "../draft";
import {
  EMPTY_TICKET_VALUES,
  basicInfoSchema,
  detailsSchema,
  ticketFormSchema,
  toCreateTicketRequest,
  type TicketFormValues,
  type TicketStep,
} from "../schemas";

const STEPS = [
  { id: 1, label: "Basic Information" },
  { id: 2, label: "Problem Details" },
  { id: 3, label: "Attachments" },
  { id: 4, label: "Review" },
] as const;

const BASIC_FIELDS = [
  "subject",
  "categoryId",
  "priority",
  "description",
] as const;

const ATTACHMENT_ACCEPT = [
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".pdf",
  ".txt",
  ".log",
  ".csv",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".zip",
] as const;

const MAX_ATTACHMENT_MB = 10;
const MAX_ATTACHMENTS = 5;

const PRIORITY_GUIDANCE =
  "Medium is the default. Choose High or Critical when work is blocked or many people are affected.";

interface SubmitResult {
  ticket: TicketResponse;
  uploadedCount: number;
  totalAttachments: number;
  attachmentFailures: string[];
}

function isTicketField(value: unknown): value is keyof TicketFormValues {
  return typeof value === "string" && value in EMPTY_TICKET_VALUES;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const ticketDraftCache = new WeakMap<object, TicketDraft | null>();

/**
 * Reads sessionStorage after hydration so the server snapshot stays empty and
 * the client snapshot is referentially stable per mounted flow.
 */
function useInitialTicketDraft(): TicketDraft | null {
  const [token] = React.useState(() => ({}));
  const getSnapshot = React.useCallback(() => {
    if (!ticketDraftCache.has(token)) {
      ticketDraftCache.set(token, loadTicketDraft());
    }
    return ticketDraftCache.get(token) ?? null;
  }, [token]);
  const subscribe = React.useCallback(() => () => {}, []);
  const getServerSnapshot = React.useCallback<() => TicketDraft | null>(
    () => null,
    [],
  );
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function CreateTicketFlow() {
  const initialDraft = useInitialTicketDraft();
  return (
    <CreateTicketForm
      key={initialDraft ? "restored-draft" : "fresh"}
      initialDraft={initialDraft}
    />
  );
}

function CreateTicketForm({
  initialDraft,
}: {
  initialDraft: TicketDraft | null;
}) {
  const [step, setStep] = React.useState<TicketStep>(
    initialDraft?.step ?? 1,
  );
  const [draftMessage, setDraftMessage] = React.useState<string | null>(
    initialDraft ? "Draft restored" : null,
  );
  const [attachments, setAttachments] = React.useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = React.useState<
    Record<string, number>
  >({});
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<SubmitResult | null>(null);

  const submittingRef = React.useRef(false);
  const autosaveReadyRef = React.useRef(false);
  const headingRefs = React.useRef<
    Partial<Record<TicketStep, HTMLHeadingElement | null>>
  >({});
  const previousStepRef = React.useRef<TicketStep>(1);

  const {
    register,
    getValues,
    setValue,
    control,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<TicketFormValues>({
    defaultValues: initialDraft?.values ?? EMPTY_TICKET_VALUES,
  });

  const watched = useWatch({ control });
  const values: TicketFormValues = { ...EMPTY_TICKET_VALUES, ...watched };

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
  });

  const categories = React.useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const activeCategories = React.useMemo(
    () => categories.filter((category) => category.active),
    [categories],
  );
  const categoriesUnavailable =
    categoriesQuery.isPending ||
    categoriesQuery.isError ||
    (categoriesQuery.isSuccess && activeCategories.length === 0);

  // Autosave the text fields and current step once the user starts editing.
  // Attachments are File objects and stay out of storage.
  const valuesKey = JSON.stringify(values);
  React.useEffect(() => {
    if (result) return;
    if (!autosaveReadyRef.current) {
      autosaveReadyRef.current = true;
      return;
    }
    saveTicketDraft({
      step,
      values: JSON.parse(valuesKey) as TicketFormValues,
    });
  }, [result, step, valuesKey]);

  // Move focus to the new step heading after navigating.
  React.useEffect(() => {
    if (previousStepRef.current === step) return;
    previousStepRef.current = step;
    headingRefs.current[step]?.focus();
  }, [step]);

  const applyIssues = (
    issues: ReadonlyArray<{
      path: ReadonlyArray<PropertyKey>;
      message: string;
    }>,
  ) => {
    for (const issue of issues) {
      const field = issue.path[0];
      if (isTicketField(field)) {
        setError(field as FieldPath<TicketFormValues>, {
          type: "manual",
          message: issue.message,
        });
      }
    }
  };

  const handleNext = () => {
    setSubmitError(null);
    if (step === 1 || step === 2) {
      clearErrors();
      const schema = step === 1 ? basicInfoSchema : detailsSchema;
      const parsed = schema.safeParse(getValues());
      if (!parsed.success) {
        applyIssues(parsed.error.issues);
        return;
      }
    }
    setDraftMessage(null);
    setStep((current) => (current < 4 ? ((current + 1) as TicketStep) : current));
  };

  const handleBack = () => {
    setSubmitError(null);
    setDraftMessage(null);
    setStep((current) => (current > 1 ? ((current - 1) as TicketStep) : current));
  };

  const handleSaveDraft = () => {
    saveTicketDraft({
      step,
      values: { ...EMPTY_TICKET_VALUES, ...getValues() },
    });
    setDraftMessage("Draft saved");
  };

  const handleSubmitTicket = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      clearErrors();
      const parsed = ticketFormSchema.safeParse(getValues());
      if (!parsed.success) {
        applyIssues(parsed.error.issues);
        const basicInvalid = parsed.error.issues.some((issue) =>
          (BASIC_FIELDS as readonly PropertyKey[]).includes(issue.path[0]),
        );
        setStep(basicInvalid ? 1 : 2);
        return;
      }

      const files = attachments;
      let ticket: TicketResponse;
      try {
        ticket = await createTicket(toCreateTicketRequest(parsed.data));
      } catch (error) {
        const normalized = toApiError(error);
        setSubmitError(normalized.message);
        for (const [field, message] of Object.entries(normalized.fieldErrors)) {
          const mapped = field === "title" ? "subject" : field;
          if (isTicketField(mapped)) {
            setError(mapped as FieldPath<TicketFormValues>, {
              type: "server",
              message,
            });
          }
        }
        return;
      }

      clearTicketDraft();
      setDraftMessage(null);

      const attachmentFailures: string[] = [];
      let uploadedCount = 0;
      for (const file of files) {
        try {
          await uploadTicketAttachment(ticket.id, file, (percent) => {
            setUploadProgress((previous) => ({
              ...previous,
              [file.name]: percent,
            }));
          });
          uploadedCount += 1;
        } catch {
          attachmentFailures.push(file.name);
        }
      }

      setResult({
        ticket,
        uploadedCount,
        totalAttachments: files.length,
        attachmentFailures,
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (result) {
    return <TicketSuccess result={result} />;
  }

  const selectedCategory =
    activeCategories.find(
      (category) => String(category.id) === values.categoryId,
    ) ??
    categories.find((category) => String(category.id) === values.categoryId);

  return (
    <div className="max-w-4xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Create Support Ticket
        </h1>
        <p className="text-sm text-muted-foreground">
          Report an IT issue and attach supporting details.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <StepProgress currentStep={step} />
        {draftMessage ? (
          <p
            role="status"
            className="text-xs font-medium text-muted-foreground"
          >
            {draftMessage}
          </p>
        ) : null}
      </div>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (step === 4) void handleSubmitTicket();
        }}
      >
        <Card>
          <CardContent className="space-y-6">
            <section
              hidden={step !== 1}
              aria-labelledby="step-basic-heading"
              className="space-y-5"
            >
              <StepHeading
                id="step-basic-heading"
                ref={(element) => {
                  headingRefs.current[1] = element;
                }}
                title="Basic Information"
                description="Start with a clear subject and the most relevant category."
              />

              <div className="space-y-2">
                <Label htmlFor="subject">Subject</Label>
                <Input
                  id="subject"
                  placeholder="e.g. VPN disconnects every 10 minutes"
                  aria-required="true"
                  aria-invalid={errors.subject ? "true" : "false"}
                  aria-describedby={
                    errors.subject ? "subject-error" : undefined
                  }
                  {...register("subject", {
                    onChange: () => {
                      clearErrors("subject");
                      setDraftMessage(null);
                    },
                  })}
                />
                {errors.subject ? (
                  <p id="subject-error" className="text-sm text-destructive">
                    {errors.subject.message}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="categoryId">Category</Label>
                  <select
                    id="categoryId"
                    aria-required="true"
                    aria-invalid={errors.categoryId ? "true" : "false"}
                    aria-describedby={
                      errors.categoryId ? "categoryId-error" : undefined
                    }
                    disabled={categoriesUnavailable}
                    value={values.categoryId}
                    onChange={(event) => {
                      setValue("categoryId", event.target.value);
                      clearErrors("categoryId");
                      setDraftMessage(null);
                    }}
                    className={cn(
                      "flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30",
                    )}
                  >
                    <option value="">
                      {categoriesQuery.isPending
                        ? "Loading categories..."
                        : categoriesQuery.isSuccess && activeCategories.length === 0
                          ? "No categories available"
                          : "Choose a category"}
                    </option>
                    {activeCategories.map((category) => (
                      <option key={category.id} value={String(category.id)}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                  {categoriesQuery.isError ? (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center gap-2 text-sm text-destructive"
                    >
                      <span>Could not load categories.</span>
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        className="h-auto p-0"
                        onClick={() => void categoriesQuery.refetch()}
                      >
                        Retry
                      </Button>
                    </div>
                  ) : null}
                  {categoriesQuery.isSuccess &&
                  activeCategories.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No categories are available right now. Contact IT support.
                    </p>
                  ) : null}
                  {errors.categoryId ? (
                    <p id="categoryId-error" className="text-sm text-destructive">
                      {errors.categoryId.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      id="priority-label"
                      className="text-sm leading-none font-medium"
                    >
                      Priority
                    </span>
                    <TooltipProvider delay={0}>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              aria-label="Priority guidance"
                              className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                            >
                              <CircleQuestionMark
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          }
                        />
                        <TooltipContent>{PRIORITY_GUIDANCE}</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <div
                    role="radiogroup"
                    aria-labelledby="priority-label"
                    aria-describedby="priority-help"
                    className="grid grid-cols-2 gap-2"
                  >
                    {TICKET_PRIORITIES.map((priority) => (
                      <label
                        key={priority}
                        htmlFor={`priority-${priority}`}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
                          values.priority === priority
                            ? "border-primary bg-primary/5"
                            : "border-input hover:bg-muted/50",
                        )}
                      >
                        <input
                          id={`priority-${priority}`}
                          type="radio"
                          name="priority"
                          value={priority}
                          className="sr-only"
                          checked={values.priority === priority}
                          onChange={() => {
                            setValue("priority", priority as TicketPriority);
                            setDraftMessage(null);
                          }}
                        />
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-3.5 shrink-0 items-center justify-center rounded-full border-2",
                            values.priority === priority
                              ? "border-primary"
                              : "border-muted-foreground/50",
                          )}
                        >
                          {values.priority === priority ? (
                            <span className="size-1.5 rounded-full bg-primary" />
                          ) : null}
                        </span>
                        <span className="font-medium">
                          {TICKET_PRIORITY_META[priority].label}
                        </span>
                      </label>
                    ))}
                  </div>
                  <p
                    id="priority-help"
                    className="text-xs text-muted-foreground"
                  >
                    Defaults to Medium. Pick High or Critical only when work is
                    blocked.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  rows={5}
                  placeholder="What were you doing, what happened, and what error did you see?"
                  aria-required="true"
                  aria-invalid={errors.description ? "true" : "false"}
                  aria-describedby={
                    errors.description ? "description-error" : "description-hint"
                  }
                  {...register("description", {
                    onChange: () => {
                      clearErrors("description");
                      setDraftMessage(null);
                    },
                  })}
                />
                <p
                  id="description-hint"
                  className="text-xs text-muted-foreground"
                >
                  Include any error messages and steps that reproduce the
                  issue.
                </p>
                {errors.description ? (
                  <p id="description-error" className="text-sm text-destructive">
                    {errors.description.message}
                  </p>
                ) : null}
              </div>
            </section>

            <section
              hidden={step !== 2}
              aria-labelledby="step-details-heading"
              className="space-y-5"
            >
              <StepHeading
                id="step-details-heading"
                ref={(element) => {
                  headingRefs.current[2] = element;
                }}
                title="Problem Details"
                description="Extra context helps IT reproduce and prioritise your issue."
              />

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="problemStartedAt">
                    When did the problem start?
                  </Label>
                  <Input
                    id="problemStartedAt"
                    type="datetime-local"
                    aria-required="true"
                    aria-invalid={errors.problemStartedAt ? "true" : "false"}
                    aria-describedby={
                      errors.problemStartedAt
                        ? "problemStartedAt-error"
                        : undefined
                    }
                    {...register("problemStartedAt", {
                      onChange: () => {
                        clearErrors("problemStartedAt");
                        setDraftMessage(null);
                      },
                    })}
                  />
                  {errors.problemStartedAt ? (
                    <p
                      id="problemStartedAt-error"
                      className="text-sm text-destructive"
                    >
                      {errors.problemStartedAt.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="affectedUsers">
                    Number of affected users (optional)
                  </Label>
                  <Input
                    id="affectedUsers"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    placeholder="e.g. 1"
                    aria-invalid={errors.affectedUsers ? "true" : "false"}
                    aria-describedby={
                      errors.affectedUsers ? "affectedUsers-error" : undefined
                    }
                    {...register("affectedUsers", {
                      onChange: () => {
                        clearErrors("affectedUsers");
                        setDraftMessage(null);
                      },
                    })}
                  />
                  {errors.affectedUsers ? (
                    <p
                      id="affectedUsers-error"
                      className="text-sm text-destructive"
                    >
                      {errors.affectedUsers.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="affectedDevice">
                    Affected device or asset (optional)
                  </Label>
                  <Input
                    id="affectedDevice"
                    placeholder="e.g. Dell Latitude 7440"
                    aria-invalid={errors.affectedDevice ? "true" : "false"}
                    {...register("affectedDevice", {
                      onChange: () => setDraftMessage(null),
                    })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="operatingSystem">
                    Operating system (optional)
                  </Label>
                  <Input
                    id="operatingSystem"
                    placeholder="e.g. Windows 11"
                    aria-invalid={errors.operatingSystem ? "true" : "false"}
                    {...register("operatingSystem", {
                      onChange: () => setDraftMessage(null),
                    })}
                  />
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="location">Location (optional)</Label>
                  <Input
                    id="location"
                    placeholder="e.g. Floor 3, Desk 14 or Remote"
                    aria-invalid={errors.location ? "true" : "false"}
                    {...register("location", {
                      onChange: () => setDraftMessage(null),
                    })}
                  />
                </div>
              </div>
            </section>

            <section
              hidden={step !== 3}
              aria-labelledby="step-attachments-heading"
              className="space-y-4"
            >
              <StepHeading
                id="step-attachments-heading"
                ref={(element) => {
                  headingRefs.current[3] = element;
                }}
                title="Attachments"
                description="Add screenshots, error images, log files or supporting documents."
              />
              <FileUploader
                accept={ATTACHMENT_ACCEPT}
                maxSizeMb={MAX_ATTACHMENT_MB}
                maxFiles={MAX_ATTACHMENTS}
                onFilesChange={(files) => {
                  setAttachments(files);
                }}
                disabled={submitting}
              />
              <p className="text-xs text-muted-foreground">
                Attachments are uploaded after you submit the ticket. They are
                not stored in drafts.
              </p>
            </section>

            <section
              hidden={step !== 4}
              aria-labelledby="step-review-heading"
              className="space-y-5"
            >
              <StepHeading
                id="step-review-heading"
                ref={(element) => {
                  headingRefs.current[4] = element;
                }}
                title="Review Your Ticket"
                description="Check the details below before submitting to IT support."
              />

              <dl className="grid gap-4 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-2">
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">Subject</dt>
                  <dd className="font-medium break-words">{values.subject}</dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">Category</dt>
                  <dd>{selectedCategory?.name ?? "—"}</dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">Priority</dt>
                  <dd className="flex items-center gap-2">
                    <PriorityBadge
                      priority={values.priority}
                      showIcon={false}
                    />
                  </dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">
                    Problem started
                  </dt>
                  <dd>
                    {values.problemStartedAt
                      ? values.problemStartedAt.replace("T", " ")
                      : "—"}
                  </dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">
                    Affected device or asset
                  </dt>
                  <dd>{values.affectedDevice || "Not provided"}</dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">
                    Operating system
                  </dt>
                  <dd>{values.operatingSystem || "Not provided"}</dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">Location</dt>
                  <dd>{values.location || "Not provided"}</dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">
                    Number of affected users
                  </dt>
                  <dd>{values.affectedUsers || "Not provided"}</dd>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Description</dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {values.description}
                  </dd>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Attachments</dt>
                  <dd>
                    {attachments.length === 0 ? (
                      <span className="text-muted-foreground">
                        No attachments
                      </span>
                    ) : (
                      <ul className="space-y-1.5">
                        {attachments.map((file) => {
                          const percent = uploadProgress[file.name];
                          return (
                            <li key={`${file.name}-${file.size}`}>
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5">
                                <span className="min-w-0 truncate">
                                  {file.name}
                                </span>
                                <span className="shrink-0 text-xs text-muted-foreground">
                                  {formatFileSize(file.size)}
                                </span>
                              </div>
                              {typeof percent === "number" &&
                              percent < 100 ? (
                                <div
                                  role="progressbar"
                                  aria-label={`Uploading ${file.name}`}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  aria-valuenow={percent}
                                  className="mt-1 h-1 overflow-hidden rounded-full bg-muted"
                                >
                                  <div
                                    className="h-full bg-primary transition-[width]"
                                    style={{ width: `${percent}%` }}
                                  />
                                </div>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </dd>
                </div>
              </dl>

              {submitError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {submitError}
                </div>
              ) : null}
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {step > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleBack}
                    disabled={submitting}
                  >
                    <ChevronLeft aria-hidden="true" />
                    Back
                  </Button>
                ) : null}
                <Link
                  href="/employee/dashboard"
                  className={buttonVariants({ variant: "outline" })}
                >
                  Cancel
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSaveDraft}
                  disabled={submitting}
                >
                  <Save aria-hidden="true" />
                  Save draft
                </Button>
                {step < 4 ? (
                  <Button type="button" onClick={handleNext} disabled={submitting}>
                    Next
                    <ChevronRight aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => void handleSubmitTicket()}
                    disabled={submitting}
                  >
                    <Send aria-hidden="true" />
                    {submitting ? "Submitting..." : "Submit Ticket"}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}

const StepHeading = React.forwardRef<
  HTMLHeadingElement,
  { id: string; title: string; description: string }
>(function StepHeading({ id, title, description }, ref) {
  return (
    <div className="space-y-1">
      <h2
        id={id}
        ref={ref}
        tabIndex={-1}
        className="text-lg font-semibold tracking-tight outline-none"
      >
        {title}
      </h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
});

function StepProgress({ currentStep }: { currentStep: TicketStep }) {
  return (
    <ol
      aria-label="Create ticket steps"
      className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4"
    >
      {STEPS.map((item) => {
        const state =
          item.id === currentStep
            ? "current"
            : item.id < currentStep
              ? "complete"
              : "upcoming";
        return (
          <li
            key={item.id}
            aria-current={state === "current" ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium sm:text-sm",
              state === "current" &&
                "border-primary bg-primary/5 text-foreground",
              state === "complete" &&
                "border-primary/30 bg-muted/40 text-muted-foreground",
              state === "upcoming" && "text-muted-foreground",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full border text-[0.65rem] font-semibold",
                state === "current" &&
                  "border-primary bg-primary text-primary-foreground",
                state === "complete" &&
                  "border-primary/40 text-primary",
              )}
            >
              {state === "complete" ? (
                <Check className="size-3" />
              ) : (
                item.id
              )}
            </span>
            <span className="min-w-0 truncate">{item.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function TicketSuccess({ result }: { result: SubmitResult }) {
  const { ticket, uploadedCount, totalAttachments, attachmentFailures } = result;
  const hasFailures = attachmentFailures.length > 0;

  return (
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardHeader className="items-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400">
            <CircleCheck className="size-6" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <CardTitle>
              <h1 className="text-2xl font-semibold tracking-tight">
                Ticket submitted successfully
              </h1>
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Your request is in the IT support queue. We will notify you when
              it is updated.
            </p>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <dl className="grid gap-4 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-2">
            <div className="space-y-0.5">
              <dt className="text-xs text-muted-foreground">Ticket Number</dt>
              <dd className="font-semibold">{ticket.ticketNumber}</dd>
            </div>
            <div className="space-y-0.5">
              <dt className="text-xs text-muted-foreground">Status</dt>
              <dd>
                <StatusBadge status={ticket.status} showIcon={false} />
              </dd>
            </div>
            <div className="space-y-0.5 sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Subject</dt>
              <dd className="font-medium break-words">{ticket.title}</dd>
            </div>
            <div className="space-y-0.5">
              <dt className="text-xs text-muted-foreground">
                Submission Date
              </dt>
              <dd>{formatDate(ticket.createdAt)}</dd>
            </div>
            <div className="space-y-0.5">
              <dt className="text-xs text-muted-foreground">Attachments</dt>
              <dd>
                {totalAttachments === 0
                  ? "None"
                  : hasFailures
                    ? `${uploadedCount} of ${totalAttachments} uploaded`
                    : `${uploadedCount} uploaded`}
              </dd>
            </div>
          </dl>

          {hasFailures ? (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {attachmentFailures
                .map((name) => `${name} could not be uploaded`)
                .join(", ")}
              . You can upload missing files from the ticket.
            </div>
          ) : null}

          <div className="flex flex-wrap justify-center gap-2">
            <Link
              href={`/employee/my-requests?ticket=${ticket.id}`}
              className={buttonVariants()}
            >
              View Ticket
            </Link>
            <Link
              href="/employee/dashboard"
              className={buttonVariants({ variant: "outline" })}
            >
              Back to Dashboard
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
