package com.corporation.servicedeskbe.ticket.dto;

import com.corporation.servicedeskbe.common.enums.TicketStatus;
import jakarta.validation.constraints.NotNull;

public record ChangeStatusRequest(
        @NotNull TicketStatus status,
        String note // Required for WAITING_FOR_EMPLOYEE, RESOLVED (resolution note), and REOPENED
) {}