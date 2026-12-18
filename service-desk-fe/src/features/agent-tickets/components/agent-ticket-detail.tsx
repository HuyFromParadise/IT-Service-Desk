"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  ConfirmationDialog,
  ErrorState,
  FileUploader,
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
import { toApiError } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import type { AttachmentResponse, TicketStatus } from "@/types/api";
import {
  deleteTicketAttachment,
  downloadTicketAttachment,
  getTicket,
  getTicketAttachments,
  getTicketHistory,
} from "@/features/ticket-detail/api";
import { triggerBlobDownload } from "@/features/ticket-detail/download";
import { formatFileSize } from "@/features/ticket-detail/model";
import { uploadTicketAttachment } from "@/features/tickets/api";
import {
  buildAgentBackHref,
  canDeleteAttachment,
  deriveAssignmentInfo,
  getSlaInfo,
} from "../detail-model";

const TERMINAL_STATUSES: readonly TicketStatus[] = ["CLOSED", "CANCELLED"];

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

function errorStatus(error: unknown): number {
  if (!error) return 0;
  return toApiError(error).status;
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
  const attachmentsQuery = useQuery({
    queryKey: attachmentsKey,
    queryFn: () => getTicketAttachments(ticketId),
    enabled: ticketLoaded,
  });

  const contentReady =
    historyQuery.isFetched && attachmentsQuery.isFetched;

  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = React.useState<
    Record<string, number>
  >({});
  const [uploading, setUploading] = React.useState(false);
  const [uploaderKey, setUploaderKey] = React.useState(0);
  const [pendingDelete, setPendingDelete] =
    React.useState<AttachmentResponse | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (attachment: AttachmentResponse) =>
      deleteTicketAttachment(attachment.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attachmentsKey });
      toast.success("Attachment deleted");
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not delete the attachment.");
    },
    onSettled: () => {
      setPendingDelete(null);
    },
  });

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
      toast.success("Attachment uploaded");
    } catch (error) {
      toast.error(errorMessage(error) ?? "Could not upload the attachment.");
    } finally {
      setUploading(false);
    }
  };

  const ticket = ticketQuery.data;
  const history = historyQuery.data ?? [];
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
          </div>

          <div className="min-w-0 space-y-6">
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
