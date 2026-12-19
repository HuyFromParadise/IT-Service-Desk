"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { parseAgentId } from "../model";
import { AgentDetail } from "./agent-detail";
import { ManagerAgentsDirectory } from "./manager-agents-directory";

/**
 * `/manager/agents` hosts both the MGR-04 agent list and the agent detail
 * view, switched by the `agent` query param (same pattern as manager tickets).
 */
export function ManagerAgentsWorkspace() {
  const searchParams = useSearchParams();
  const agentId = parseAgentId(searchParams.toString());

  if (agentId !== null) {
    return <AgentDetail agentId={agentId} />;
  }

  return <ManagerAgentsDirectory />;
}
