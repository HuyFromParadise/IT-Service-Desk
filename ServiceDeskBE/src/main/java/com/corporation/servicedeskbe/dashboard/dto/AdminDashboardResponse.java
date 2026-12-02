package com.corporation.servicedeskbe.dashboard.dto;

import java.util.List;

public record AdminDashboardResponse(
        long totalUsers,
        long totalDepartments,
        long totalTickets,
        List<PriorityCountDto> ticketsByPriority,
        SlaComplianceDto slaCompliance
) {}
