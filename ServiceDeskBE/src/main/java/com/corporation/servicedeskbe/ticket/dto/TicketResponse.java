package com.corporation.servicedeskbe.ticket.dto;

import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.common.enums.TicketStatus;

import java.time.Instant;

public record TicketResponse(
        Long id,
        String ticketNumber,
        String title,
        String description,
        Long categoryId,
        String categoryName,
        TicketPriority priority,
        TicketStatus status,
        Long createdById,
        String createdByName,
        Long assignedToId,
        String assignedToName,
        Long departmentId,
        String departmentName,
        String resolutionNote,
        Instant slaDueAt,
        String slaStatus,
        Instant createdAt,
        Instant updatedAt,
        Instant resolvedAt,
        Instant closedAt
) {}