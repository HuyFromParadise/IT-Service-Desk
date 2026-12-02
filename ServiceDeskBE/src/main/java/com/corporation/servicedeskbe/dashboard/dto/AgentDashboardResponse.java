package com.corporation.servicedeskbe.dashboard.dto;

public record AgentDashboardResponse(
        long assignedTickets,
        long inProgressTickets,
        long resolvedTickets,
        long overdueAssignedTickets
) {}