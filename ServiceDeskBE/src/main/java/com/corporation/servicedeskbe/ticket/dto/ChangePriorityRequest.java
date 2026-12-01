package com.corporation.servicedeskbe.ticket.dto;

import com.corporation.servicedeskbe.common.enums.TicketPriority;
import jakarta.validation.constraints.NotNull;

public record ChangePriorityRequest(
        @NotNull TicketPriority priority,
        String note
) {}