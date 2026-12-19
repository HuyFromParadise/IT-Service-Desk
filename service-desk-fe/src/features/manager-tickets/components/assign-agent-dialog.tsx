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
import { toApiError } from "@/lib/api-error";
import type { TicketResponse } from "@/types/api";
import { assignDepartmentTicket, getDepartmentAgents } from "../api";

const NATIVE_SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message;
}

interface AssignAgentDialogProps {
  ticket: TicketResponse;
  onClose: () => void;
  onAssigned: (updated: TicketResponse, agentName: string | null) => void;
}

export function AssignAgentDialog({
  ticket,
  onClose,
  onAssigned,
}: AssignAgentDialogProps) {
  const isReassign = ticket.assignedToId !== null;
  const departmentId = ticket.departmentId;
  const [selectedAgentId, setSelectedAgentId] = React.useState("");
  const selectId = "assign-agent-select";

  const agentsQuery = useQuery({
    queryKey: ["manager", "department-agents", departmentId],
    queryFn: () => getDepartmentAgents(departmentId as number),
    enabled: departmentId !== null,
  });

  const assignMutation = useMutation({
    mutationFn: (agentId: number) =>
      assignDepartmentTicket(ticket.id, agentId),
    onSuccess: (updated, agentId) => {
      const agentName =
        updated.assignedToName ??
        agentsQuery.data?.find((agent) => agent.id === agentId)?.fullName ??
        null;
      onAssigned(updated, agentName);
    },
    onError: (error) => {
      toast.error(errorMessage(error) ?? "Could not assign ticket");
    },
  });

  const agents = agentsQuery.data ?? [];
  const pending = assignMutation.isPending;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isReassign ? "Reassign" : "Assign"} {ticket.ticketNumber}
          </DialogTitle>
          <DialogDescription className="line-clamp-2">
            {ticket.title}
            {ticket.assignedToName
              ? ` · Currently assigned to ${ticket.assignedToName}`
              : " · Currently unassigned"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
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
              description="There are no active agents in this department."
            />
          ) : (
            <>
              <Label htmlFor={selectId}>Assign to agent</Label>
              <select
                id={selectId}
                value={selectedAgentId}
                onChange={(event) => setSelectedAgentId(event.target.value)}
                className={NATIVE_SELECT_CLASS}
              >
                <option value="">Select an agent</option>
                {agents.map((agent) => (
                  <option
                    key={agent.id}
                    value={String(agent.id)}
                    disabled={agent.id === ticket.assignedToId}
                  >
                    {agent.fullName}
                    {agent.id === ticket.assignedToId ? " (current)" : ""}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={
              !selectedAgentId ||
              departmentId === null ||
              agentsQuery.isPending ||
              agentsQuery.isError ||
              pending
            }
            onClick={() => assignMutation.mutate(Number(selectedAgentId))}
          >
            {pending
              ? isReassign
                ? "Reassigning..."
                : "Assigning..."
              : isReassign
                ? "Reassign Agent"
                : "Assign Agent"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
