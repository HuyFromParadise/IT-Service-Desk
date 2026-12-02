package com.corporation.servicedeskbe.dashboard.dto;

public record AgentWorkloadDto(
        Long agentId,
        String agentName,
        String agentEmail,
        long activeTickets,
        long inProgressTickets,
        long overdueTickets
) {}