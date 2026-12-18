"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Circle,
  CircleCheck,
  Clock,
  Download,
  Paperclip,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  CommentInput,
  ConfirmationDialog,
  ErrorState,
  FileUploader,
  LoadingState,
  PriorityBadge,
  StatusBadge,
  UserAvatar,
  type CommentSubmission,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  addTicketComment,
  changeTicketStatus,
  closeTicket,
  downloadTicketAttachment,
  getTicket,
  getTicketAttachments,
  getTicketComments,
  getTicketHistory,
  reopenTicket,
} from "@/features/ticket-detail/api";
import { triggerBlobDownload } from "@/features/ticket-detail/download";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { formatDate } from "@/lib/format";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { uploadTicketAttachment } from "@/features/tickets/api";
import { useAuthStore } from "@/stores/auth-store";
import type {
  AttachmentResponse,
  CommentResponse,
  TicketStatus,
} from "@/types/api";
import {
  buildMyRequestsBackHref,
  formatFileSize,
  getAssignmentInfo,
  getTicketActionAvailability,
  isCommentEdited,
} from "../model";
import { buildTicketProgress } from "../progress";
import { ReopenTicketDialog } from "./reopen-ticket-dialog";
import { ResolutionFeedbackPanel } from "./resolution-feedback";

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

const TIME_FORMAT = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : TIME_FORMAT.format(date);
}

function describeError(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  const normalized = toApiError(error);
  return normalized.message || undefined;
}

function getErrorStatus(error: unknown): number {
  if (!error) return 0;
  return toApiError(error).status;
}

interface CommentGroup {
  date: string;
  items: CommentResponse[];
}

function groupComments(comments: readonly CommentResponse[]): CommentGroup[] {
  const groups: CommentGroup[] = [];
  for (const comment of comments) {
    const date = formatDate(comment.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.items.push(comment);
    else groups.push({ date, items: [comment] });
  }
  return groups;
}

interface EmployeeTicketDetailProps {
  ticketId: number;
}

export function EmployeeTicketDetail({ ticketId }: EmployeeTicketDetailProps) {
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const action = searchParams.get("action");
  const backHref = buildMyRequestsBackHref(search);
  const currentUser = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();

  const ticketKey = ["ticket-detail", ticketId, "ticket"] as const;
  const historyKey = ["ticket-detail", ticketId, "history"] as const;
  const commentsKey = ["ticket-detail", ticketId, "comments"] as const;
  const attachmentsKey = ["ticket-detail", ticketId, "attachments"] as const;

  const ticketQuery = useQuery({
    queryKey: ticketKey,
    queryFn: () => getTicket(ticketId),
  });

  const ticketLoaded = ticketQuery.isSuccess;

  const historyQuery = useQuery({
    queryKey: historyKey,
    queryFn: () => getTicketHistory(ticketId),
    enabled: ticketLoaded,
  });
  const commentsQuery = useQuery({
    queryKey: commentsKey,
    queryFn: () => getTicketComments(ticketId),
    enabled: ticketLoaded,
  });
  const attachmentsQuery = useQuery({
    queryKey: attachmentsKey,
    queryFn: () => getTicketAttachments(ticketId),
    enabled: ticketLoaded,
  });

  const contentReady =
    historyQuery.isFetched &&
    commentsQuery.isFetched &&
    attachmentsQuery.isFetched;

  const conversationRef = React.useRef<HTMLElement>(null);

  const [dialog, setDialog] = React.useState<"confirm" | "close" | null>(
    null,
  );
  const [reopenOpen, setReopenOpen] = React.useState(false);
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = React.useState<
    Record<string, number>
  >({});
  const [uploading, setUploading] = React.useState(false);
  const [uploaderKey, setUploaderKey] = React.useState(0);

  const invalidateAfterChange = (keys: readonly (readonly unknown[])[]) => {
    for (const key of keys) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };

  const closeMutation = useMutation({
    mutationFn: (note?: string) =>
      note === undefined ? closeTicket(ticketId) : closeTicket(ticketId, note),
    onSuccess: (updated) => {
      queryClient.setQueryData(ticketKey, updated);
      invalidateAfterChange([historyKey, commentsKey, attachmentsKey]);
      toast.success("Ticket closed");
    },
  });

  const reopenMutation = useMutation({
    mutationFn: (reason: string) => reopenTicket(ticketId, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData(ticketKey, updated);
      invalidateAfterChange([historyKey, commentsKey, attachmentsKey]);
      toast.success("Ticket reopened");
    },
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: TicketStatus) =>
      changeTicketStatus(ticketId, nextStatus),
    onSuccess: (updated) => {
      queryClient.setQueryData(ticketKey, updated);
      invalidateAfterChange([historyKey, commentsKey, attachmentsKey]);
    },
  });

  const commentMutation = useMutation({
    mutationFn: ({ content }: { content: string; attachments: File[] }) =>
      addTicketComment(ticketId, content),
    onMutate: async ({ content }) => {
      await queryClient.cancelQueries({ queryKey: commentsKey });
      const previous = queryClient.getQueryData<CommentResponse[]>(commentsKey);
      const optimisticId = -Date.now();
      const now = new Date().toISOString();
      const optimistic: CommentResponse = {
        id: optimisticId,
        ticketId,
        userId: currentUser?.id ?? null,
        authorName: currentUser?.fullName ?? "You",
        content,
        internal: false,
        deleted: false,
        createdAt: now,
        updatedAt: now,
      };
      queryClient.setQueryData<CommentResponse[]>(commentsKey, (current) => [
        ...(current ?? []),
        optimistic,
      ]);
      return { previous, optimisticId };
    },
    onError: (_error, _variables, context) => {
      if (!context) return;
      if (context.previous === undefined) {
        queryClient.setQueryData<CommentResponse[]>(
          commentsKey,
          (current) =>
            current?.filter((item) => item.id !== context.optimisticId),
        );
      } else {
        queryClient.setQueryData(commentsKey, context.previous);
      }
    },
    onSuccess: (created, _variables, context) => {
      queryClient.setQueryData<CommentResponse[]>(commentsKey, (current) => {
        const withoutOptimistic = (current ?? []).filter(
          (item) => item.id !== context?.optimisticId,
        );
        return withoutOptimistic.some((item) => item.id === created.id)
          ? withoutOptimistic
          : [...withoutOptimistic, created];
      });
      void queryClient.invalidateQueries({ queryKey: commentsKey });
    },
  });

  React.useEffect(() => {
    if (action !== "comment" && action !== "respond") return;
    if (!contentReady) return;
    const textarea = conversationRef.current?.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Comment"]',
    );
    textarea?.focus();
  }, [action, contentReady]);

  const handleReopen = async (reason: string) => {
    try {
      await reopenMutation.mutateAsync(reason);
      setReopenOpen(false);
    } catch (error) {
      throw new Error(describeError(error) ?? "Could not reopen the ticket.");
    }
  };

  const handleClose = async (kind: "confirm" | "close") => {
    try {
      await closeMutation.mutateAsync(
        kind === "confirm" ? "Resolution confirmed by the requester" : undefined,
      );
      setDialog(null);
    } catch (error) {
      toast.error(describeError(error) ?? "Could not close the ticket.");
    }
  };

  const handleCommentSubmit = async ({
    body,
    attachments,
  }: CommentSubmission) => {
    const shouldResume = availability?.canReplyToAgent ?? false;
    await commentMutation.mutateAsync({ content: body, attachments });
    for (const file of attachments) {
      await uploadTicketAttachment(ticketId, file);
    }
    if (attachments.length > 0) {
      void queryClient.invalidateQueries({ queryKey: attachmentsKey });
    }
    if (shouldResume) {
      await statusMutation.mutateAsync("IN_PROGRESS");
    }
    toast.success(shouldResume ? "Reply sent" : "Comment added");
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0 || uploading) return;
    setUploading(true);
    try {
      for (const file of selectedFiles) {
        await uploadTicketAttachment(ticketId, file, (percent) => {
          setUploadProgress((current) => ({ ...current, [file.name]: percent }));
        });
      }
      setSelectedFiles([]);
      setUploadProgress({});
      setUploaderKey((key) => key + 1);
      await queryClient.invalidateQueries({ queryKey: attachmentsKey });
      toast.success("Attachment uploaded");
    } catch (error) {
      toast.error(describeError(error) ?? "Could not upload the attachment.");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (attachment: AttachmentResponse) => {
    try {
      const blob = await downloadTicketAttachment(attachment.id);
      triggerBlobDownload(blob, attachment.fileName);
    } catch (error) {
      toast.error(describeError(error) ?? "Could not download the attachment.");
    }
  };

  const focusComposer = () => {
    const textarea = conversationRef.current?.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Comment"]',
    );
    textarea?.focus();
  };

  const ticket = ticketQuery.data;
  const availability = ticket
    ? getTicketActionAvailability(ticket.status)
    : null;

  const backLink = (
    <Link
      href={backHref}
      className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "gap-1.5")}
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to My Requests
    </Link>
  );

  let body: React.ReactNode = null;

  if (ticketQuery.isPending) {
    body = <LoadingState label="Loading ticket" rows={6} />;
  } else if (ticketQuery.isError) {
    const forbidden = getErrorStatus(ticketQuery.error) === 403;
    body = forbidden ? (
      <ErrorState
        title="You do not have access to this ticket"
        description={describeError(ticketQuery.error)}
      />
    ) : (
      <ErrorState
        title="Could not load ticket"
        description={describeError(ticketQuery.error)}
        onRetry={() => void ticketQuery.refetch()}
      />
    );
  } else if (ticket && !contentReady) {
    body = <LoadingState label="Loading ticket" rows={6} />;
  } else if (ticket && availability) {
    const history = historyQuery.data ?? [];
    const attachments = attachmentsQuery.data ?? [];
    const comments = commentsQuery.data ?? [];
    const progressSteps = buildTicketProgress(ticket, history);
    const assignment = getAssignmentInfo(history);
    const assignedName =
      ticket.assignedToName ?? assignment?.agentName ?? null;
    const isAssigned = Boolean(
      ticket.assignedToId !== null || assignedName || assignment,
    );
    const showFeedback =
      isFeatureEnabled("ticketFeedback") && availability.canShowFeedback;

    body = (
      <>
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-muted-foreground">
              {ticket.ticketNumber}
            </span>
            <PriorityBadge priority={ticket.priority} showIcon={false} />
            <StatusBadge status={ticket.status} showIcon={false} />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {ticket.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            Submitted <span>{formatDate(ticket.createdAt)}</span>
          </p>
        </header>

        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <section
              aria-labelledby="problem-information-heading"
              className="min-w-0 space-y-4 rounded-xl border bg-card p-4 text-card-foreground"
            >
              <h2
                id="problem-information-heading"
                className="font-semibold"
              >
                Problem Information
              </h2>

              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-1 sm:col-span-2">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Subject
                  </dt>
                  <dd className="font-medium break-words">{ticket.title}</dd>
                </div>
                <div className="min-w-0 space-y-1 sm:col-span-2">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Description
                  </dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {ticket.description}
                  </dd>
                </div>
                <div className="min-w-0 space-y-1">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Category
                  </dt>
                  <dd>{ticket.categoryName ?? "—"}</dd>
                </div>
                <div className="min-w-0 space-y-1">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Priority
                  </dt>
                  <dd>
                    <PriorityBadge
                      priority={ticket.priority}
                      showIcon={false}
                    />
                  </dd>
                </div>
                <div className="min-w-0 space-y-1">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Submitted
                  </dt>
                  <dd>{formatDate(ticket.createdAt)}</dd>
                </div>
                {ticket.resolutionNote ? (
                  <div className="min-w-0 space-y-1 sm:col-span-2">
                    <dt className="text-xs font-medium text-muted-foreground">
                      Resolution note
                    </dt>
                    <dd className="whitespace-pre-wrap break-words">
                      {ticket.resolutionNote}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-sm font-medium">
                  <Paperclip className="size-4" aria-hidden="true" />
                  Attachments
                </h3>
                {attachments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No attachments yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {attachments.map((attachment) => (
                      <li
                        key={attachment.id}
                        className="flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2"
                      >
                        <Paperclip
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {attachment.fileName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatFileSize(attachment.fileSize)}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Download ${attachment.fileName}`}
                          onClick={() => void handleDownload(attachment)}
                        >
                          <Download aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section
              aria-labelledby="assignment-information-heading"
              className="min-w-0 space-y-3 rounded-xl border bg-card p-4 text-card-foreground"
            >
              <h2
                id="assignment-information-heading"
                className="font-semibold"
              >
                Assignment Information
              </h2>
              {isAssigned ? (
                <div className="flex min-w-0 items-start gap-3">
                  <UserAvatar
                    name={assignedName ?? "IT Support Agent"}
                    size="lg"
                    decorative
                  />
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium break-words">
                      {assignedName ?? "IT Support Agent"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {ticket.departmentName ?? "—"}
                    </p>
                    {assignment ? (
                      <p className="text-sm text-muted-foreground">
                        Assigned{" "}
                        <span>{formatDate(assignment.assignedAt)}</span>
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Your request is waiting to be assigned to an IT support agent.
                </p>
              )}
            </section>

            <section
              aria-labelledby="ticket-progress-heading"
              className="min-w-0 space-y-4 rounded-xl border bg-card p-4 text-card-foreground"
            >
              <h2 id="ticket-progress-heading" className="font-semibold">
                Ticket Progress
              </h2>
              <ol className="space-y-4">
                {progressSteps.map((step) => (
                  <li
                    key={step.id}
                    data-state={step.state}
                    aria-current={step.state === "current" ? "step" : undefined}
                    className="flex items-start gap-3"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border",
                        step.state === "done" &&
                          "border-green-600 bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300",
                        step.state === "current" &&
                          "border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300",
                        step.state === "pending" &&
                          "border-border text-muted-foreground",
                      )}
                    >
                      {step.state === "done" ? (
                        <CircleCheck className="size-4" aria-hidden="true" />
                      ) : step.state === "current" ? (
                        <Clock className="size-4" aria-hidden="true" />
                      ) : (
                        <Circle className="size-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p
                        className={cn(
                          "text-sm",
                          step.state === "pending" &&
                            "text-muted-foreground",
                          step.state === "current" && "font-medium",
                        )}
                      >
                        {step.label}
                      </p>
                      {step.timestamp ? (
                        <p className="text-xs text-muted-foreground">
                          {formatDate(step.timestamp)} ·{" "}
                          {formatTime(step.timestamp)}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <div className="min-w-0 space-y-6">
            <section
              aria-labelledby="employee-actions-heading"
              className="min-w-0 space-y-3 rounded-xl border bg-card p-4 text-card-foreground"
            >
              <h2 id="employee-actions-heading" className="font-semibold">
                Employee Actions
              </h2>

              {!availability.canComment ? (
                <p className="text-sm text-muted-foreground">
                  {ticket.status === "CANCELLED"
                    ? "This ticket is cancelled and can no longer be updated."
                    : "This ticket is closed and can no longer be updated."}
                </p>
              ) : (
                <div className="space-y-4">
                  {availability.canReplyToAgent ||
                  availability.canConfirmResolution ||
                  availability.canReopen ||
                  availability.canClose ? (
                    <div className="flex flex-wrap gap-2">
                      {availability.canReplyToAgent ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={focusComposer}
                        >
                          <Send aria-hidden="true" />
                          Reply to Agent
                        </Button>
                      ) : null}
                      {availability.canConfirmResolution ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setDialog("confirm")}
                        >
                          <CircleCheck aria-hidden="true" />
                          Confirm Resolution
                        </Button>
                      ) : null}
                      {availability.canReopen ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setReopenOpen(true)}
                        >
                          <RotateCcw aria-hidden="true" />
                          Reopen Ticket
                        </Button>
                      ) : null}
                      {availability.canClose ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setDialog("close")}
                        >
                          <XCircle aria-hidden="true" />
                          Close Ticket
                        </Button>
                      ) : null}
                    </div>
                  ) : null}

                  {availability.canUpload ? (
                    <div className="space-y-2">
                      <h3 className="text-sm font-medium">Upload Attachment</h3>
                      <FileUploader
                        key={uploaderKey}
                        accept={ATTACHMENT_ACCEPT}
                        maxSizeMb={10}
                        progress={uploadProgress}
                        disabled={uploading}
                        onFilesChange={setSelectedFiles}
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={selectedFiles.length === 0 || uploading}
                        onClick={() => void handleUpload()}
                      >
                        {uploading ? "Uploading…" : "Upload selected files"}
                      </Button>
                    </div>
                  ) : null}
                </div>
              )}
            </section>

            {showFeedback ? <ResolutionFeedbackPanel /> : null}

            <section
              ref={conversationRef}
              aria-labelledby="conversation-heading"
              className="min-w-0 space-y-4 rounded-xl border bg-card p-4 text-card-foreground"
            >
              <h2 id="conversation-heading" className="font-semibold">
                Conversation
              </h2>

              {commentsQuery.isError ? (
                <ErrorState
                  title="Could not load the conversation"
                  description={describeError(commentsQuery.error)}
                  onRetry={() => void commentsQuery.refetch()}
                />
              ) : commentsQuery.isPending ? (
                <LoadingState label="Loading conversation" rows={3} />
              ) : (
                <>
                  {comments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No comments yet. Start the conversation below.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {groupComments(comments).map((group) => (
                        <div key={group.date} className="space-y-3">
                          <p className="text-center text-xs font-medium text-muted-foreground">
                            {group.date}
                          </p>
                          <ul className="space-y-3">
                            {group.items.map((comment) => {
                              const own =
                                currentUser !== null &&
                                comment.userId === currentUser.id;
                              return (
                                <li
                                  key={comment.id}
                                  className="flex min-w-0 items-start gap-3"
                                >
                                  <UserAvatar
                                    name={comment.authorName}
                                    size="sm"
                                    decorative
                                  />
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                      <span className="font-medium text-foreground">
                                        {comment.authorName}
                                      </span>
                                      {own ? (
                                        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                                          You
                                        </span>
                                      ) : null}
                                      <span className="text-muted-foreground">
                                        {formatTime(comment.createdAt)}
                                      </span>
                                      {isCommentEdited(comment) ? (
                                        <span className="text-muted-foreground">
                                          (edited)
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="text-sm whitespace-pre-wrap break-words">
                                      {comment.content}
                                    </p>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}

                  {availability.canComment ? (
                    <CommentInput
                      onSubmit={handleCommentSubmit}
                      submitLabel={
                        availability.canReplyToAgent
                          ? "Send reply"
                          : "Add comment"
                      }
                      placeholder={
                        availability.canReplyToAgent
                          ? "Reply to the IT agent…"
                          : "Write a comment…"
                      }
                    />
                  ) : null}
                </>
              )}
            </section>
          </div>
        </div>

        <ConfirmationDialog
          open={dialog !== null}
          onOpenChange={(open) => {
            if (!open && !closeMutation.isPending) setDialog(null);
          }}
          title={
            dialog === "confirm" ? "Confirm resolution?" : "Close ticket?"
          }
          description={
            dialog === "confirm"
              ? "Let the IT team know your issue is resolved so they can close the ticket."
              : "Closing the ticket marks it as complete. You will still be able to view its details."
          }
          confirmLabel={
            dialog === "confirm" ? "Confirm resolution" : "Close ticket"
          }
          loading={closeMutation.isPending}
          onConfirm={() => {
            if (dialog === "confirm") void handleClose("confirm");
            else if (dialog === "close") void handleClose("close");
          }}
        />

        <ReopenTicketDialog
          open={reopenOpen}
          onOpenChange={setReopenOpen}
          onConfirm={handleReopen}
          pending={reopenMutation.isPending}
        />
      </>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      <div>{backLink}</div>
      {body}
    </div>
  );
}
