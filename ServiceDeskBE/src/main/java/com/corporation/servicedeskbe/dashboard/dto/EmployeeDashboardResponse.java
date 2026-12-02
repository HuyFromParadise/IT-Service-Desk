package com.corporation.servicedeskbe.dashboard.dto;

import java.util.List;

public record EmployeeDashboardResponse(
        long myTotalTickets,
        long openTickets,
        long resolvedTickets,
        List<RecentActivityDto> recentActivity
) {}