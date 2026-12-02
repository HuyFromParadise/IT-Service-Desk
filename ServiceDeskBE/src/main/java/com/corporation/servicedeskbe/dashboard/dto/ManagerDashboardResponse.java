package com.corporation.servicedeskbe.dashboard.dto;

import java.util.List;

public record ManagerDashboardResponse(
        Long departmentId,
        String departmentName,
        long departmentTickets,
        long openTickets,
        long unassignedTickets,
        long overdueTickets,
        List<AgentWorkloadDto> agentWorkload
) {}