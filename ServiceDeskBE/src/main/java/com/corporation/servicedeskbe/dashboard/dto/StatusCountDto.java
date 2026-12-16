package com.corporation.servicedeskbe.dashboard.dto;

import com.corporation.servicedeskbe.common.enums.TicketStatus;

public record StatusCountDto(
        TicketStatus status,
        long count
) {}
