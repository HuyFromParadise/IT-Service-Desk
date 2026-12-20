"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, Paperclip } from "lucide-react";
import { toast } from "sonner";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  SlaBadge,
  StatusBadge,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  downloadTicketAttachment,
  getTicket,
  getTicketAttachments,
  getTicketComments,
  getTicketHistory,
} from "@/features/ticket-detail/api";
import { triggerBlobDownload } from "@/features/ticket-detail/download";
import { formatFileSize } from "@/features/ticket-detail/model";
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AttachmentResponse } from "@/types/api";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message || undefined;
}

function formatHistoryAction(action: string): string {
  return action
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

interface AdminTicketDetailProps {
  ticketId: number;
  focusHistory?: boolean;
  backHref?: string;
}

/**
 * ADM-05 read-only ticket view. Reuses the ticket detail endpoints and
 * presentation primitives but deliberately exposes no workflow mutations:
 * administrators monitor tickets while agents and managers perform actions.
 */
export function AdminTicketDetail({
  ticketId,
  focusHistory = false,
  backHref = "/admin/tickets",
}: AdminTicketDetailProps) {
  const ticketKey = ["ticket-detail", ticketId, "ticket"] as const;
  const historyKey = ["ticket-detail", ticketId, "history"] as const;
  const commentsKey = ["ticket-detail", ticketId, "comments"] as const;
  const attachmentsKey = ["ticket-detail", ticketId, "attachments"] as const;

  const ticketQuery = useQuery({
    queryKey: ticketKey,
    queryFn: () => getTicket(ticketId),
  });
  const loaded = ticketQuery.isSuccess;

  const historyQuery = useQuery({
    queryKey: historyKey,
    queryFn: () => getTicketHistory(ticketId),
    enabled: loaded,
  });
  const commentsQuery = useQuery({
    queryKey: commentsKey,
    queryFn: () => getTicketComments(ticketId),
    enabled: loaded,
  });
  const attachmentsQuery = useQuery({
    queryKey: attachmentsKey,
    queryFn: () => getTicketAttachments(ticketId),
    enabled: loaded,
  });

  React.useEffect(() => {
    if (!focusHistory || !loaded) return;
    const history = document.getElementById("ticket-history");
    history?.scrollIntoView?.({ block: "start" });
  }, [focusHistory, loaded]);

  const handleDownload = async (attachment: AttachmentResponse) => {
    try {
      const blob = await downloadTicketAttachment(attachment.id);
      triggerBlobDownload(blob, attachment.fileName);
    } catch (error) {
      toast.error(errorMessage(error) ?? "Could not download the attachment.");
    }
  };

  const ticket = ticketQuery.data;
  const history = historyQuery.data ?? [];
  const comments = commentsQuery.data ?? [];
  const attachments = attachmentsQuery.data ?? [];

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href={backHref}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          <ArrowLeft aria-hidden="true" />
          Back to all tickets
        </Link>
      </div>

      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        Read-only administrator view. Workflow actions are disabled here;
        changes are made by the assigned agent or department manager and are
        recorded in the audit log.
      </p>

      {ticketQuery.isError ? (
        <>
          <h1 className="sr-only">Ticket Details</h1>
          <ErrorState
            title="Could not load ticket"
            description={errorMessage(ticketQuery.error)}
            onRetry={() => void ticketQuery.refetch()}
          />
        </>
      ) : ticketQuery.isPending || !ticket ? (
        <>
          <h1 className="sr-only">Ticket Details</h1>
          <LoadingState label="Loading ticket details" rows={6} />
        </>
      ) : (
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
              Submitted <span>{formatDate(ticket.createdAt)}</span> by{" "}
              {ticket.createdByName ?? "Unknown requester"}
            </p>
          </header>

          <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-6">
              <Card className="min-w-0">
                <CardHeader>
                  <CardTitle>Ticket Information</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-xs font-medium text-muted-foreground">
                      Description
                    </h2>
                    <p className="whitespace-pre-wrap break-words text-sm">
                      {ticket.description}
                    </p>
                  </div>
                  <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Category</dt>
                      <dd className="font-medium">
                        {ticket.categoryName ?? "—"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Department</dt>
                      <dd className="font-medium">
                        {ticket.departmentName ?? "—"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Created By</dt>
                      <dd className="font-medium">
                        {ticket.createdByName ?? "—"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Assigned Agent</dt>
                      <dd className="font-medium">
                        {ticket.assignedToName ?? "Unassigned"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Created At</dt>
                      <dd className="font-medium">
                        {formatDate(ticket.createdAt)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Updated At</dt>
                      <dd className="font-medium">
                        {formatDate(ticket.updatedAt)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">SLA Deadline</dt>
                      <dd className="font-medium">
                        {ticket.slaDueAt ? formatDate(ticket.slaDueAt) : "—"}
                      </dd>
                    </div>
                    {ticket.resolutionNote ? (
                      <div className="min-w-0 sm:col-span-2 lg:col-span-3">
                        <dt className="text-muted-foreground">
                          Resolution Note
                        </dt>
                        <dd className="whitespace-pre-wrap break-words font-medium">
                          {ticket.resolutionNote}
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  <div className="space-y-2">
                    <h2 className="flex items-center gap-1.5 text-sm font-medium">
                      <Paperclip className="size-4" aria-hidden="true" />
                      Attachments
                    </h2>
                    {attachmentsQuery.isError ? (
                      <ErrorState
                        title="Could not load attachments"
                        description={errorMessage(attachmentsQuery.error)}
                        onRetry={() => void attachmentsQuery.refetch()}
                      />
                    ) : attachmentsQuery.isPending ? (
                      <LoadingState label="Loading attachments" rows={2} />
                    ) : attachments.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No attachments for this ticket.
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
                </CardContent>
              </Card>

              <section
                id="ticket-history"
                aria-labelledby="ticket-history-heading"
                className="min-w-0"
              >
                <Card className="min-w-0">
                  <CardHeader>
                    <CardTitle id="ticket-history-heading">
                      Ticket History
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="min-w-0">
                    {historyQuery.isError ? (
                      <ErrorState
                        title="Could not load ticket history"
                        description={errorMessage(historyQuery.error)}
                        onRetry={() => void historyQuery.refetch()}
                      />
                    ) : historyQuery.isPending ? (
                      <LoadingState label="Loading ticket history" rows={3} />
                    ) : history.length === 0 ? (
                      <EmptyState
                        title="No history recorded yet"
                        description="Changes to this ticket will appear here."
                      />
                    ) : (
                      <ol className="space-y-3">
                        {history.map((entry) => (
                          <li
                            key={entry.id}
                            className="rounded-lg border p-3 text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-medium">
                                {formatHistoryAction(entry.actionType)}
                              </p>
                              <time
                                dateTime={entry.createdAt}
                                className="text-xs text-muted-foreground"
                              >
                                {formatDate(entry.createdAt)}
                              </time>
                            </div>
                            <p className="mt-1 text-muted-foreground">
                              {entry.changedByName ?? "System"}
                              {entry.fieldName
                                ? ` · ${entry.fieldName}`
                                : ""}
                              {entry.oldValue || entry.newValue
                                ? `: ${entry.oldValue ?? "—"} → ${
                                    entry.newValue ?? "—"
                                  }`
                                : ""}
                            </p>
                            {entry.note ? (
                              <p className="mt-1">Note: {entry.note}</p>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    )}
                  </CardContent>
                </Card>
              </section>
            </div>

            <section
              aria-labelledby="conversation-heading"
              className="min-w-0"
            >
              <Card className="min-w-0">
                <CardHeader>
                  <CardTitle id="conversation-heading">Conversation</CardTitle>
                </CardHeader>
                <CardContent className="min-w-0">
                  {commentsQuery.isError ? (
                    <ErrorState
                      title="Could not load the conversation"
                      description={errorMessage(commentsQuery.error)}
                      onRetry={() => void commentsQuery.refetch()}
                    />
                  ) : commentsQuery.isPending ? (
                    <LoadingState label="Loading conversation" rows={3} />
                  ) : comments.length === 0 ? (
                    <EmptyState
                      title="No comments yet"
                      description="Replies between the requester and support agents will appear here."
                    />
                  ) : (
                    <ul className="space-y-4">
                      {comments.map((comment) => (
                        <li key={comment.id} className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-medium text-foreground">
                              {comment.authorName}
                            </span>
                            {comment.internal ? (
                              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                                Internal
                              </span>
                            ) : null}
                            <span className="text-muted-foreground">
                              {formatDate(comment.createdAt)}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap break-words text-sm">
                            {comment.content}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
