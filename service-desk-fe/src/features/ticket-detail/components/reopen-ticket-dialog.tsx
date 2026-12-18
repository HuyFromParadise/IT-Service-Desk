"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ReopenTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => Promise<void> | void;
  pending?: boolean;
}

export function ReopenTicketDialog({
  open,
  onOpenChange,
  onConfirm,
  pending = false,
}: ReopenTicketDialogProps) {
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const trimmed = reason.trim();
  const canSubmit = trimmed.length > 0 && !pending;

  const close = () => {
    if (pending) return;
    setReason("");
    setError(null);
    onOpenChange(false);
  };

  const submit = async () => {
    if (!canSubmit) return;
    setError(null);
    try {
      await onConfirm(trimmed);
      setReason("");
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Could not reopen the ticket. Try again.",
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
        else onOpenChange(true);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reopen ticket</DialogTitle>
          <DialogDescription>
            Tell the IT team what is still not working so they can continue
            working on your request.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="reopen-reason">Reason for reopening</Label>
          <Textarea
            id="reopen-reason"
            value={reason}
            rows={3}
            disabled={pending}
            placeholder="Describe what is still wrong"
            onChange={(event) => setReason(event.target.value)}
          />
          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={close}
          >
            Cancel
          </Button>
          <Button
            type="button"
            aria-label="Reopen ticket"
            disabled={!canSubmit}
            onClick={() => void submit()}
          >
            {pending ? "Reopening…" : "Confirm reopen"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
