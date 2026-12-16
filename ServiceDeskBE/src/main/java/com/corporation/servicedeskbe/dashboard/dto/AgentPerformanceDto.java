package com.corporation.servicedeskbe.dashboard.dto;

public record AgentPerformanceDto(
        Long agentId,
        String agentName,
        String agentEmail,
        long activeTickets,
        long resolvedTickets,
        long overdueTickets
) {}
