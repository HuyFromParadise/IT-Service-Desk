package com.corporation.servicedeskbe.dashboard.dto;

import com.corporation.servicedeskbe.common.enums.TicketPriority;

public record PriorityCountDto(
        TicketPriority priority,
        long count
) {}