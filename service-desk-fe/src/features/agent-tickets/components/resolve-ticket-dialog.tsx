"use client";

import * as React from "react";
import { FileUploader } from "@/components/shared";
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
import { toApiError } from "@/lib/api-error";

export interface ResolutionFormValues {
  summary: string;
  details: string;
  rootCause: string;
  attachments: File[];
}

interface ResolveTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (values: ResolutionFormValues) => void | Promise<void>;
  pending?: boolean;
  ticketNumber?: string;
}

function resolveErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message || "Could not resolve the ticket.";
}

export function ResolveTicketDialog({
  open,
  onOpenChange,
  onConfirm,
  pending = false,
  ticketNumber,
}: ResolveTicketDialogProps) {
  const [summary, setSummary] = React.useState("");
  const [details, setDetails] = React.useState("");
  const [rootCause, setRootCause] = React.useState("");
  const [attachments, setAttachments] = React.useState<File[]>([]);
  const [uploaderKey, setUploaderKey] = React.useState(0);
  const [summaryError, setSummaryError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const handleConfirm = async () => {
    const trimmedSummary = summary.trim();
    if (!trimmedSummary) {
      setSummaryError("Resolution summary is required.");
      return;
    }
    setSummaryError(null);
    setSubmitError(null);

    try {
      await onConfirm({
        summary: trimmedSummary,
        details: details.trim(),
        rootCause: rootCause.trim(),
        attachments,
      });
      setSummary("");
      setDetails("");
      setRootCause("");
      setAttachments([]);
      setUploaderKey((key) => key + 1);
    } catch (error) {
      setSubmitError(resolveErrorMessage(error));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!pending) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Resolve ticket</DialogTitle>
          <DialogDescription>
            Share the resolution with the employee
            {ticketNumber ? ` for ${ticketNumber}` : ""}. The summary is
            required; details and root cause are optional.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="resolution-summary">
              Resolution Summary <span aria-hidden="true">*</span>
            </Label>
            <Input
              id="resolution-summary"
              value={summary}
              disabled={pending}
              aria-required="true"
              aria-invalid={summaryError ? "true" : undefined}
              aria-describedby={
                summaryError ? "resolution-summary-error" : undefined
              }
              placeholder="What fixed the issue?"
              maxLength={300}
              onChange={(event) => {
                setSummary(event.target.value);
                if (summaryError) setSummaryError(null);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="resolution-details">Resolution Details</Label>
            <Textarea
              id="resolution-details"
              value={details}
              disabled={pending}
              rows={3}
              maxLength={2000}
              placeholder="Steps taken, configuration changes, or follow-up notes."
              onChange={(event) => setDetails(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="resolution-root-cause">
              Root Cause <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="resolution-root-cause"
              value={rootCause}
              disabled={pending}
              rows={2}
              maxLength={1000}
              placeholder="Why did this happen?"
              onChange={(event) => setRootCause(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium">Resolution Attachments</p>
            <FileUploader
              key={uploaderKey}
              maxSizeMb={10}
              disabled={pending}
              onFilesChange={setAttachments}
            />
          </div>

          {summaryError ? (
            <p
              id="resolution-summary-error"
              role="alert"
              className="text-xs text-destructive"
            >
              {summaryError}
            </p>
          ) : null}
          {submitError ? (
            <p role="alert" className="text-xs text-destructive">
              {submitError}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={pending}
            onClick={() => void handleConfirm()}
          >
            {pending ? "Resolving..." : "Confirm Resolution"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
