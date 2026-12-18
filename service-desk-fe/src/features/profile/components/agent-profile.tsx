"use client";

import { useQuery } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "@/components/shared";
import { getAgentDashboard } from "@/features/dashboard/api";
import { ProfileView } from "./profile-view";

export function AgentProfile() {
  const statsQuery = useQuery({
    queryKey: ["dashboard", "agent"],
    queryFn: getAgentDashboard,
  });

  const stats = (
    <section
      aria-label="Assigned Ticket Statistics"
      className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6"
    >
      <h2 className="text-lg font-semibold">Assigned Ticket Statistics</h2>
      {statsQuery.isPending ? (
        <LoadingState label="Loading ticket statistics" rows={1} />
      ) : statsQuery.isError ? (
        <ErrorState
          title="Could not load ticket statistics"
          description={
            statsQuery.error instanceof Error &&
            statsQuery.error.message.trim()
              ? statsQuery.error.message
              : "Please try again later."
          }
          onRetry={() => void statsQuery.refetch()}
        />
      ) : (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              { label: "Assigned Tickets", value: statsQuery.data.assignedTickets },
              {
                label: "In Progress",
                value: statsQuery.data.inProgressTickets,
              },
              { label: "Resolved", value: statsQuery.data.resolvedTickets },
              { label: "Overdue", value: statsQuery.data.overdueAssignedTickets },
            ] as const
          ).map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-border bg-muted/30 p-3"
            >
              <dt className="text-xs font-medium text-muted-foreground">
                {stat.label}
              </dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );

  return <ProfileView stats={stats} />;
}
