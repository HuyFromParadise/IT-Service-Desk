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
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type TicketPriority,
} from "@/constants/ticket";
import type { TicketResponse } from "@/types/api";

const NATIVE_SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

interface PriorityChangeDialogProps {
  ticket: TicketResponse;
  onClose: () => void;
  onConfirm: (priority: TicketPriority, note: string) => void;
}

export function PriorityChangeDialog({
  ticket,
  onClose,
  onConfirm,
}: PriorityChangeDialogProps) {
  const [priority, setPriority] = React.useState<TicketPriority>(
    ticket.priority,
  );
  const [note, setNote] = React.useState("");
  const noteId = "priority-change-note";
  const noteHintId = "priority-change-note-hint";
  const priorityId = "priority-change-priority";

  const trimmedNote = note.trim();
  const canSubmit =
    priority !== ticket.priority && trimmedNote.length > 0;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change priority for {ticket.ticketNumber}</DialogTitle>
          <DialogDescription>
            {ticket.title} · Current priority:{" "}
            {TICKET_PRIORITY_META[ticket.priority].label}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={priorityId}>New priority</Label>
            <select
              id={priorityId}
              value={priority}
              onChange={(event) =>
                setPriority(event.target.value as TicketPriority)
              }
              className={NATIVE_SELECT_CLASS}
            >
              {TICKET_PRIORITIES.map((option) => (
                <option key={option} value={option}>
                  {TICKET_PRIORITY_META[option].label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor={noteId}>Audit note</Label>
            <Textarea
              id={noteId}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              placeholder="Explain why the priority is changing"
              aria-describedby={noteHintId}
            />
            <p
              id={noteHintId}
              className="text-xs text-muted-foreground"
            >
              Required for the ticket history and audit trail.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!canSubmit}
            onClick={() => onConfirm(priority, trimmedNote)}
          >
            Confirm Priority Change
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
