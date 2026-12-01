package com.corporation.servicedeskbe.ticket.dto;

import com.corporation.servicedeskbe.common.enums.SlaStatusFilter;
import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.common.enums.TicketStatus;

import java.time.Instant;

public record TicketFilterRequest(
        String ticketNumber,
        TicketStatus status,
        TicketPriority priority,
        Long categoryId,
        Long assignedToId,
        Long departmentId,
        Instant createdFrom,
        Instant createdTo,
        SlaStatusFilter slaStatus
) {}
