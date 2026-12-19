"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared";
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
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
} from "@/constants/ticket";
import { toApiError } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { TicketResponse } from "@/types/api";
import {
  assignDepartmentTicket,
  getDepartmentAgentRoster,
} from "../api";
import {
  AGENT_WORKLOAD_CAPACITY,
  buildAgentAssignmentOptions,
  canSubmitAssignment,
  type AgentAssignmentOption,
} from "../model";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

interface AssignAgentDialogProps {
  ticket: TicketResponse;
  /** Department tickets used to derive workload and supported categories. */
  departmentTickets?: readonly TicketResponse[];
  onClose: () => void;
  onAssigned: (updated: TicketResponse) => void;
}

interface TicketSummaryRow {
  label: string;
  value: string;
}

export function AssignAgentDialog({
  ticket,
  departmentTickets = [],
  onClose,
  onAssigned,
}: AssignAgentDialogProps) {
  const isReassign = ticket.assignedToId !== null;
  const departmentId = ticket.departmentId;
  const [selectedAgentId, setSelectedAgentId] = React.useState<number | null>(
    null,
  );
  const [note, setNote] = React.useState("");
  const submittingRef = React.useRef(false);
  const noteId = React.useId();
  const radioGroupName = React.useId();

  const agentsQuery = useQuery({
    queryKey: [
      "manager",
      "department-agent-roster",
      departmentId,
    ],
    queryFn: () =>
      getDepartmentAgentRoster(departmentId as number),
    enabled: departmentId !== null,
  });

  const assignMutation = useMutation({
    mutationFn: (input: { agentId: number; note: string }) =>
      assignDepartmentTicket(ticket.id, input.agentId, input.note),
    onSuccess: (updated) => {
      submittingRef.current = false;
      const agentName =
        updated.assignedToName ??
        agents.find((option) => option.id === updated.assignedToId)?.fullName ??
        null;
      toast.success(
        `Ticket ${updated.ticketNumber} ${
          isReassign ? "reassigned" : "assigned"
        } to ${agentName ?? "agent"}`,
      );
      onAssigned(updated);
    },
    onError: (error) => {
      submittingRef.current = false;
      toast.error(errorMessage(error) ?? "Could not assign ticket");
    },
  });

  const agents = buildAgentAssignmentOptions(
    agentsQuery.data ?? [],
    departmentTickets,
    ticket.assignedToId,
  );

  const selectedAgent =
    selectedAgentId === null
      ? undefined
      : agents.find((option) => option.id === selectedAgentId);

  const rosterReady =
    departmentId !== null &&
    !agentsQuery.isPending &&
    !agentsQuery.isError &&
    agents.length > 0;

  const pending = assignMutation.isPending;
  const canSubmit = canSubmitAssignment(
    ticket,
    selectedAgent,
    note,
  );

  const ticketSummary: TicketSummaryRow[] = [
    { label: "Ticket Number", value: ticket.ticketNumber },
    { label: "Subject", value: ticket.title },
    { label: "Description", value: ticket.description },
    { label: "Category", value: ticket.categoryName ?? "Not set" },
    {
      label: "Priority",
      value: TICKET_PRIORITY_META[ticket.priority].label,
    },
    { label: "Created By", value: ticket.createdByName ?? "Unknown" },
    { label: "Department", value: ticket.departmentName ?? "Unassigned" },
    {
      label: "Current Status",
      value: TICKET_STATUS_META[ticket.status].label,
    },
  ];

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || pending) return;
    if (!selectedAgent || !canSubmit) return;
    submittingRef.current = true;
    assignMutation.mutate({
      agentId: selectedAgent.id,
      note: note.trim(),
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isReassign ? "Reassign" : "Assign"} {ticket.ticketNumber}
          </DialogTitle>
          <DialogDescription>
            {ticket.title} —{" "}
            {ticket.assignedToName
              ? `Currently assigned to ${ticket.assignedToName}`
              : "Currently unassigned"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section aria-label="Ticket information" className="space-y-2">
            <h3 className="text-sm font-medium">Ticket Information</h3>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-2">
              {ticketSummary.map((row) => (
                <div key={row.label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">
                    {row.label}
                  </dt>
                  <dd className="break-words">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {departmentId === null ? (
            <p role="alert" className="text-sm text-destructive">
              This ticket has no department assigned, so no agents can be
              selected.
            </p>
          ) : agentsQuery.isPending ? (
            <LoadingState label="Loading agents" rows={2} />
          ) : agentsQuery.isError ? (
            <ErrorState
              title="Could not load department agents"
              description={errorMessage(agentsQuery.error)}
              onRetry={() => void agentsQuery.refetch()}
            />
          ) : agents.length === 0 ? (
            <EmptyState
              title="No agents available"
              description="There are no agents in this department yet."
            />
          ) : (
            <form className="space-y-5" onSubmit={handleSubmit}>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">
                  Agent Selection
                </legend>
                <div className="grid gap-2">
                  {agents.map((agent) => (
                    <AgentOptionCard
                      key={agent.id}
                      agent={agent}
                      name={radioGroupName}
                      checked={selectedAgentId === agent.id}
                      onSelect={() => setSelectedAgentId(agent.id)}
                    />
                  ))}
                </div>
              </fieldset>

              <section
                aria-label="Assignment information"
                className="space-y-3"
              >
                {selectedAgent && selectedAgent.highWorkload ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm"
                  >
                    <p className="font-medium text-amber-700 dark:text-amber-400">
                      High workload warning
                    </p>
                    <p>
                      {selectedAgent.fullName} has{" "}
                      {selectedAgent.activeTickets} active tickets, which is
                      at or above the high-workload threshold of{" "}
                      {AGENT_WORKLOAD_CAPACITY}.
                    </p>
                  </div>
                ) : null}

                <p className="text-sm">
                  <span className="text-muted-foreground">
                    Selected Agent:{" "}
                  </span>
                  <span className="font-medium">
                    {selectedAgent
                      ? selectedAgent.fullName
                      : "None selected"}
                  </span>
                </p>

                <div className="space-y-2">
                  <Label htmlFor={noteId}>Assignment Note</Label>
                  <Textarea
                    id={noteId}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={3}
                    placeholder="Explain why this agent is being assigned"
                  />
                </div>
              </section>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={pending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!canSubmit || pending}>
                  {pending
                    ? isReassign
                      ? "Reassigning..."
                      : "Assigning..."
                    : isReassign
                      ? "Reassign Agent"
                      : "Assign Agent"}
                </Button>
              </DialogFooter>
            </form>
          )}

          {!rosterReady ? (
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={pending}
              >
                Cancel
              </Button>
            </DialogFooter>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface AgentOptionCardProps {
  agent: AgentAssignmentOption;
  name: string;
  checked: boolean;
  onSelect: () => void;
}

function AgentOptionCard({
  agent,
  name,
  checked,
  onSelect,
}: AgentOptionCardProps) {
  const statusLabel = agent.active
    ? "Active"
    : agent.status === "LOCKED"
      ? "Locked"
      : "Inactive";

  return (
    <label
      className={cn(
        "flex cursor-pointer flex-col gap-2 rounded-lg border p-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring/50",
        checked && "border-primary bg-primary/5",
        !agent.selectable && "cursor-not-allowed opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <input
            type="radio"
            name={name}
            value={agent.id}
            checked={checked}
            disabled={!agent.selectable}
            onChange={onSelect}
            aria-label={`Select ${agent.fullName}`}
            className="mt-0.5 size-4 accent-primary"
          />
          <div className="min-w-0">
            <p className="font-medium">{agent.fullName}</p>
            <p className="text-xs text-muted-foreground">
              Employee Code: {agent.employeeCode}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-xs",
              agent.active
                ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                : "border-muted-foreground/40 text-muted-foreground",
            )}
          >
            {statusLabel}
          </span>
          {agent.currentAgent ? (
            <span className="rounded-full border border-primary/40 px-2 py-0.5 text-xs text-primary">
              Current agent
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-1 text-xs sm:grid-cols-2">
        <p className="min-w-0">
          <span className="text-muted-foreground">Supported categories: </span>
          <span>
            {agent.supportedCategories.length > 0
              ? agent.supportedCategories.join(", ")
              : "No categories yet"}
          </span>
        </p>
        <p>
          <span className="text-muted-foreground">Active tickets: </span>
          <span>{agent.activeTickets}</span>
        </p>
      </div>

      <div className="flex items-center gap-2">
        <progress
          value={agent.workloadPercent}
          max={100}
          aria-label={`${agent.fullName} workload`}
          aria-valuenow={agent.workloadPercent}
          className={cn(
            "h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:transition-all [&::-webkit-progress-value]:rounded-full",
            "[&::-webkit-progress-value]:bg-current",
            "[&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-current",
            agent.highWorkload
              ? "text-destructive"
              : agent.workloadPercent >= 60
                ? "text-amber-500"
                : "text-primary",
          )}
        />
        <span className="w-10 shrink-0 text-right text-xs">
          {agent.workloadPercent}%
        </span>
      </div>

      {agent.highWorkload ? (
        <p className="text-xs font-medium text-destructive">High workload</p>
      ) : null}
    </label>
  );
}
