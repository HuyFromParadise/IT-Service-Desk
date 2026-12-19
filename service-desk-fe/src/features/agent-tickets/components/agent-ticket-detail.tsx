"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  CircleCheck,
  CircleHelp,
  Download,
  FilePlus2,
  Flag,
  MessageSquare,
  Paperclip,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Tag,
  Trash2,
  UserPlus,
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
  SlaBadge,
  StatusBadge,
  UserAvatar,
  type CommentSubmission,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TICKET_STATUS_META } from "@/constants/ticket";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import type {
  AttachmentResponse,
  CommentResponse,
  TicketStatus,
} from "@/types/api";
import {
  addTicketComment,
  changeTicketStatus,
  deleteTicketAttachment,
  downloadTicketAttachment,
  getTicket,
  getTicketAttachments,
  getTicketComments,
  getTicketHistory,
} from "@/features/ticket-detail/api";
import { triggerBlobDownload } from "@/features/ticket-detail/download";
import { formatFileSize, isCommentEdited } from "@/features/ticket-detail/model";
import { uploadTicketAttachment } from "@/features/tickets/api";
import {
  buildAgentBackHref,
  buildResolutionNote,
  canDeleteAttachment,
  deriveAssignmentInfo,
  describeHistoryEntry,
  getAgentActionAvailability,
  getSlaInfo,
  type HistoryCategory,
} from "../detail-model";
import { ResolveTicketDialog, type ResolutionFormValues } from "./resolve-ticket-dialog";

const TERMINAL_STATUSES: readonly TicketStatus[] = ["CLOSED", "CANCELLED"];

const HISTORY_ICONS: Record<HistoryCategory, React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>> = {
  created: FilePlus2,
  assigned: UserPlus,
  status: RefreshCw,
  priority: Flag,
  category: Tag,
  department: Building2,
  comment: MessageSquare,
  attachment: Paperclip,
  resolved: CircleCheck,
  closed: Archive,
  reopened: RotateCcw,
  cancelled: XCircle,
};

const TIME_FORMAT = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : TIME_FORMAT.format(date);
}

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function errorStatus(error: unknown): number {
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

interface DetailRowProps {
  label: string;
  children: React.ReactNode;
  className?: string;
}

function DetailRow({ label, children, className }: DetailRowProps) {
  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

interface AgentTicketDetailProps {
  ticketId: number;
}

export function AgentTicketDetail({ ticketId }: AgentTicketDetailProps) {
  const searchParams = useSearchParams();
  const backHref = buildAgentBackHref(searchParams.toString());
  const currentUser = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const now = new Date();

  const ticketKey = ["agent-ticket-detail", ticketId, "ticket"] as const;
  const historyKey = ["agent-ticket-detail", ticketId, "history"] as const;
  const commentsKey = ["agent-ticket-detail", ticketId, "comments"] as const;
  const attachmentsKey = [
    "agent-ticket-detail",
    ticketId,
    "attachments",
  ] as const;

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

  const conversationRef = React.useRef<HTMLDivElement>(null);

  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = React.useState<
    Record<string, number>
  >({});
  const [uploading, setUploading] = React.useState(false);
  const [uploaderKey, setUploaderKey] = React.useState(0);
  const [pendingDelete, setPendingDelete] =
    React.useState<AttachmentResponse | null>(null);
  const [infoOpen, setInfoOpen] = React.useState(false);
  const [infoNote, setInfoNote] = React.useState("");
  const [infoError, setInfoError] = React.useState<string | null>(null);
  const [resolveOpen, setResolveOpen] = React.useState(false);

  const invalidateTicketLists = () => {
    void queryClient.invalidateQueries({
      queryKey: ["tickets", "assigned-to-me"],
    });
    void queryClient.invalidateQueries({ queryKey: ["dashboard", "agent"] });
    void queryClient.invalidateQueries({ queryKey: ["reports"] });
  };

  const statusMutation = useMutation({
    mutationFn: ({
      status,
      note,
    }: {
      status: TicketStatus;
      note?: string;
    }) =>
      note
        ? changeTicketStatus(ticketId, status, note)
        : changeTicketStatus(ticketId, status),
    onSuccess: (updated) => {
      queryClient.setQueryData(ticketKey, updated);
      void queryClient.invalidateQueries({ queryKey: historyKey });
      invalidateTicketLists();
    },
  });

  const resolveMutation = useMutation({
    mutationFn: async ({
      note,
      attachments,
    }: {
      note: string;
      attachments: File[];
    }) => {
      for (const file of attachments) {
        await uploadTicketAttachment(ticketId, file);
      }
      return changeTicketStatus(ticketId, "RESOLVED", note);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(ticketKey, updated);
      void queryClient.invalidateQueries({ queryKey: historyKey });
      void queryClient.invalidateQueries({ queryKey: attachmentsKey });
      invalidateTicketLists();
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: attachmentsKey });
    },
  });

  const commentMutation = useMutation({
    mutationFn: (content: string) => addTicketComment(ticketId, content),
  });

  const deleteMutation = useMutation({
    mutationFn: (attachment: AttachmentResponse) =>
      deleteTicketAttachment(attachment.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attachmentsKey });
      void queryClient.invalidateQueries({ queryKey: historyKey });
      toast.success("Attachment deleted");
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not delete the attachment.");
    },
    onSettled: () => {
      setPendingDelete(null);
    },
  });

  const focusComposer = () => {
    const textarea = conversationRef.current?.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Comment"]',
    );
    textarea?.focus();
  };

  const handleDownload = async (attachment: AttachmentResponse) => {
    try {
      const blob = await downloadTicketAttachment(attachment.id);
      triggerBlobDownload(blob, attachment.fileName);
    } catch (error) {
      toast.error(errorMessage(error) ?? "Could not download the attachment.");
    }
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0 || uploading) return;
    setUploading(true);
    try {
      for (const file of selectedFiles) {
        await uploadTicketAttachment(ticketId, file, (percent) => {
          setUploadProgress((current) => ({
            ...current,
            [file.name]: percent,
          }));
        });
      }
      setSelectedFiles([]);
      setUploadProgress({});
      setUploaderKey((key) => key + 1);
      await queryClient.invalidateQueries({ queryKey: attachmentsKey });
      void queryClient.invalidateQueries({ queryKey: historyKey });
      toast.success("Attachment uploaded");
    } catch (error) {
      toast.error(errorMessage(error) ?? "Could not upload the attachment.");
    } finally {
      setUploading(false);
    }
  };

  const handleStatusChange = async (status: TicketStatus) => {
    try {
      await statusMutation.mutateAsync({ status });
      toast.success(
        status === "IN_PROGRESS"
          ? "Ticket moved to In Progress"
          : "Ticket status updated",
      );
    } catch (error) {
      toast.error(
        errorMessage(error) ?? "Could not update the ticket status.",
      );
    }
  };

  const handleStatusMenuSelect = (target: TicketStatus) => {
    if (target === "WAITING_FOR_EMPLOYEE") {
      setInfoError(null);
      setInfoNote("");
      setInfoOpen(true);
      return;
    }
    if (target === "RESOLVED") {
      setResolveOpen(true);
      return;
    }
    void handleStatusChange(target);
  };

  const handleRequestInfo = async () => {
    const note = infoNote.trim();
    if (!note) {
      setInfoError("Please describe the information needed.");
      return;
    }
    setInfoError(null);
    try {
      await statusMutation.mutateAsync({
        status: "WAITING_FOR_EMPLOYEE",
        note,
      });
      setInfoOpen(false);
      setInfoNote("");
      toast.success("Information requested");
    } catch (error) {
      setInfoError(
        errorMessage(error) ?? "Could not request more information.",
      );
    }
  };

  const handleResolve = async (values: ResolutionFormValues) => {
    const note = buildResolutionNote({
      summary: values.summary,
      details: values.details,
      rootCause: values.rootCause,
    });
    if (!note) throw new Error("Resolution summary is required.");
    await resolveMutation.mutateAsync({
      note,
      attachments: values.attachments,
    });
    setResolveOpen(false);
    toast.success("Ticket resolved");
  };

  const handleCommentSubmit = async ({
    body,
    attachments,
  }: CommentSubmission) => {
    const shouldResume = ticket?.status === "WAITING_FOR_EMPLOYEE";
    await commentMutation.mutateAsync(body);
    await queryClient.invalidateQueries({ queryKey: commentsKey });
    void queryClient.invalidateQueries({ queryKey: historyKey });
    for (const file of attachments) {
      await uploadTicketAttachment(ticketId, file);
    }
    if (attachments.length > 0) {
      await queryClient.invalidateQueries({ queryKey: attachmentsKey });
    }
    if (shouldResume) {
      await statusMutation.mutateAsync({ status: "IN_PROGRESS" });
      toast.success("Reply sent");
    } else {
      toast.success("Comment added");
    }
  };

  const ticket = ticketQuery.data;
  const history = historyQuery.data ?? [];
  const comments = commentsQuery.data ?? [];
  const attachments = attachmentsQuery.data ?? [];

  let body: React.ReactNode = null;

  if (ticketQuery.isPending) {
    body = <LoadingState label="Loading ticket" rows={6} />;
  } else if (ticketQuery.isError) {
    body =
      errorStatus(ticketQuery.error) === 403 ? (
        <ErrorState
          title="You do not have access to this ticket"
          description={errorMessage(ticketQuery.error)}
        />
      ) : (
        <ErrorState
          title="Could not load ticket"
          description={errorMessage(ticketQuery.error)}
          onRetry={() => void ticketQuery.refetch()}
        />
      );
  } else if (ticket && !contentReady) {
    body = <LoadingState label="Loading ticket" rows={6} />;
  } else if (ticket) {
    const isTerminal = TERMINAL_STATUSES.includes(ticket.status);
    const assignment = deriveAssignmentInfo(history);
    const sla = getSlaInfo(ticket, now);
    const availability = getAgentActionAvailability(ticket.status);
    const actionPending =
      statusMutation.isPending || resolveMutation.isPending;
    const commentGroups = groupComments(comments);

    body = (
      <>
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-muted-foreground">
              {ticket.ticketNumber}
            </span>
            <PriorityBadge priority={ticket.priority} showIcon={false} />
            <StatusBadge status={ticket.status} showIcon={false} />
            {ticket.slaStatus ? (
              <SlaBadge status={ticket.slaStatus} showIcon={false} />
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {ticket.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            Created <span>{formatDate(ticket.createdAt)}</span>
          </p>
        </header>

        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <Card
              role="region"
              aria-label="Ticket Information"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Ticket Information</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <DetailRow label="Subject" className="sm:col-span-2">
                    {ticket.title}
                  </DetailRow>
                  <DetailRow
                    label="Description"
                    className="sm:col-span-2"
                  >
                    <span className="block whitespace-pre-wrap">
                      {ticket.description}
                    </span>
                  </DetailRow>
                  <DetailRow label="Category">
                    {ticket.categoryName ?? "—"}
                  </DetailRow>
                  <DetailRow label="Created By">
                    {ticket.createdByName ?? "—"}
                  </DetailRow>
                  <DetailRow label="Department">
                    {ticket.departmentName ?? "—"}
                  </DetailRow>
                  <DetailRow label="Created At">
                    {formatDate(ticket.createdAt)}
                  </DetailRow>
                  <DetailRow label="Last Updated At">
                    {formatDate(ticket.updatedAt)}
                  </DetailRow>
                  {ticket.resolutionNote ? (
                    <DetailRow
                      label="Resolution Note"
                      className="sm:col-span-2"
                    >
                      <span className="block whitespace-pre-wrap">
                        {ticket.resolutionNote}
                      </span>
                    </DetailRow>
                  ) : null}
                </dl>
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="Assignment Information"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Assignment Information</CardTitle>
              </CardHeader>
              <CardContent>
                {assignment ? (
                  <dl className="grid gap-4 sm:grid-cols-2">
                    <DetailRow label="Assigned Agent">
                      {assignment.agentName}
                    </DetailRow>
                    <DetailRow label="Assigned By">
                      {assignment.assignedByName ?? "—"}
                    </DetailRow>
                    <DetailRow label="Assigned Date">
                      {formatDate(assignment.assignedAt)}
                    </DetailRow>
                    <DetailRow label="Assignment Note">
                      {assignment.note ?? "—"}
                    </DetailRow>
                  </dl>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No agent is assigned to this ticket.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="Attachments"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Attachments</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {attachments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No attachments yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {attachments.map((attachment) => (
                      <li
                        key={attachment.id}
                        className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {attachment.fileName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {attachment.fileType} ·{" "}
                            {formatFileSize(attachment.fileSize)} ·{" "}
                            {attachment.uploadedByName ?? "Unknown"} ·{" "}
                            {formatDate(attachment.createdAt)}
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
                        {canDeleteAttachment(
                          attachment.uploadedById,
                          currentUser?.id ?? null,
                          ticket.status,
                        ) ? (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Delete ${attachment.fileName}`}
                            onClick={() => setPendingDelete(attachment)}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}

                {!isTerminal ? (
                  <div className="space-y-2">
                    <FileUploader
                      key={uploaderKey}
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
                      Upload Attachment
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="Communication"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Communication</CardTitle>
              </CardHeader>
              <CardContent>
                <div ref={conversationRef} className="space-y-4">
                  {commentsQuery.isError ? (
                    <ErrorState
                      title="Could not load the conversation"
                      description={errorMessage(commentsQuery.error)}
                      onRetry={() => void commentsQuery.refetch()}
                    />
                  ) : commentsQuery.isPending ? (
                    <LoadingState
                      label="Loading conversation"
                      rows={3}
                    />
                  ) : (
                    <>
                      {comments.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No comments yet. Start the conversation below.
                        </p>
                      ) : (
                        <div className="space-y-4">
                          {commentGroups.map((group) => (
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
                                          {comment.internal ? (
                                            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                                              Internal note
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
                          submitLabel="Send reply"
                          placeholder="Reply to the employee..."
                        />
                      ) : null}
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="min-w-0 space-y-6">
            <Card
              role="region"
              aria-label="Agent Actions"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Agent Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {availability.canComment ? (
                  <div className="flex flex-wrap gap-2">
                    {availability.canStartWorking ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={actionPending}
                        onClick={() => void handleStatusChange("IN_PROGRESS")}
                      >
                        <Play aria-hidden="true" />
                        Start Working
                      </Button>
                    ) : null}

                    {availability.canContinueWorking ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={actionPending}
                        onClick={() => void handleStatusChange("IN_PROGRESS")}
                      >
                        <Play aria-hidden="true" />
                        Continue Working
                      </Button>
                    ) : null}

                    {availability.canRequestInfo ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={actionPending}
                        onClick={() => {
                          setInfoError(null);
                          setInfoNote("");
                          setInfoOpen(true);
                        }}
                      >
                        <CircleHelp aria-hidden="true" />
                        Request More Information
                      </Button>
                    ) : null}

                    {availability.canResolve ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={actionPending}
                        onClick={() => setResolveOpen(true)}
                      >
                        <CheckCircle2 aria-hidden="true" />
                        Resolve Ticket
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={actionPending}
                      onClick={focusComposer}
                    >
                      <Send aria-hidden="true" />
                      Reply to Employee
                    </Button>
                  </div>
                ) : null}

                {availability.statusTargets.length > 0 ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      disabled={actionPending}
                      render={
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={actionPending}
                        />
                      }
                    >
                      Change Status
                      <ChevronDown aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {availability.statusTargets.map((target) => (
                        <DropdownMenuItem
                          key={target}
                          disabled={actionPending}
                          onClick={() => handleStatusMenuSelect(target)}
                        >
                          {TICKET_STATUS_META[target].label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}

                {!availability.canComment ? (
                  <p className="text-sm text-muted-foreground">
                    {ticket.status === "CANCELLED"
                      ? "This ticket is cancelled and can no longer be updated."
                      : "This ticket is closed and can no longer be updated."}
                  </p>
                ) : null}

                {availability.canComment &&
                availability.statusTargets.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {ticket.status === "NEW"
                      ? "A manager must open this ticket before work can start."
                      : "No agent status changes are available for this ticket."}
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="SLA Information"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>SLA Information</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-4">
                  <DetailRow label="Resolution Deadline">
                    {sla.deadlineLabel}
                  </DetailRow>
                  <DetailRow label="Remaining Time">
                    {sla.remainingLabel ?? "—"}
                  </DetailRow>
                </dl>

                {sla.breachMessage ? (
                  <p className="mt-3 text-sm font-medium text-destructive">
                    {sla.breachMessage}
                  </p>
                ) : null}
                {sla.approachingMessage ? (
                  <p className="mt-3 text-sm font-medium text-orange-700 dark:text-orange-400">
                    {sla.approachingMessage}
                  </p>
                ) : null}
                {!sla.hasDeadline ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    No SLA deadline is set for this ticket.
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card
              role="region"
              aria-label="Ticket History"
              className="min-w-0"
            >
              <CardHeader>
                <CardTitle>Ticket History</CardTitle>
              </CardHeader>
              <CardContent>
                {historyQuery.isError ? (
                  <ErrorState
                    title="Could not load ticket history"
                    description={errorMessage(historyQuery.error)}
                    onRetry={() => void historyQuery.refetch()}
                  />
                ) : history.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No history has been recorded yet.
                  </p>
                ) : (
                  <ol className="space-y-4">
                    {history.map((entry) => {
                      const presentation = describeHistoryEntry(entry);
                      const Icon = HISTORY_ICONS[presentation.category];
                      return (
                        <li
                          key={entry.id}
                          className="flex min-w-0 items-start gap-3"
                        >
                          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border bg-muted/50 text-muted-foreground">
                            <Icon className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <p className="text-sm font-medium">
                                {presentation.label}
                              </p>
                              {presentation.detail ? (
                                <p className="text-xs break-words text-muted-foreground">
                                  {presentation.detail}
                                </p>
                              ) : null}
                            </div>
                            {entry.note ? (
                              <p className="text-sm break-words whitespace-pre-wrap">
                                {entry.note}
                              </p>
                            ) : null}
                            <p className="text-xs text-muted-foreground">
                              {entry.changedByName ?? "System"} ·{" "}
                              {formatDate(entry.createdAt)} ·{" "}
                              {formatTime(entry.createdAt)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <ConfirmationDialog
          open={pendingDelete !== null}
          onOpenChange={(open) => {
            if (!open && !deleteMutation.isPending) setPendingDelete(null);
          }}
          title="Delete attachment?"
          description={
            pendingDelete
              ? `This permanently removes ${pendingDelete.fileName} from the ticket.`
              : undefined
          }
          confirmLabel="Delete attachment"
          destructive
          loading={deleteMutation.isPending}
          onConfirm={() => {
            if (pendingDelete) deleteMutation.mutate(pendingDelete);
          }}
        />

        <Dialog
          open={infoOpen}
          onOpenChange={(nextOpen) => {
            if (statusMutation.isPending) return;
            setInfoOpen(nextOpen);
            if (!nextOpen) {
              setInfoError(null);
              setInfoNote("");
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Request More Information</DialogTitle>
              <DialogDescription>
                Tell the employee exactly what you need to continue working on{" "}
                {ticket.ticketNumber}.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label htmlFor="info-needed">Information needed</Label>
              <Textarea
                id="info-needed"
                value={infoNote}
                disabled={statusMutation.isPending}
                rows={4}
                maxLength={2000}
                placeholder="Describe the details, logs, or screenshots required."
                onChange={(event) => {
                  setInfoNote(event.target.value);
                  if (infoError) setInfoError(null);
                }}
              />
              {infoError ? (
                <p role="alert" className="text-xs text-destructive">
                  {infoError}
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={statusMutation.isPending}
                onClick={() => setInfoOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={statusMutation.isPending}
                onClick={() => void handleRequestInfo()}
              >
                {statusMutation.isPending ? "Sending..." : "Send Request"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ResolveTicketDialog
          open={resolveOpen}
          onOpenChange={(nextOpen) => {
            if (!resolveMutation.isPending) setResolveOpen(nextOpen);
          }}
          onConfirm={handleResolve}
          pending={resolveMutation.isPending}
          ticketNumber={ticket.ticketNumber}
        />
      </>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      <div>
        <Link
          href={backHref}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "gap-1.5",
          )}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to My Tickets
        </Link>
      </div>
      {body}
    </div>
  );
}
