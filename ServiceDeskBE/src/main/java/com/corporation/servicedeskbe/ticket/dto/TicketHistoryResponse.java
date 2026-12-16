package com.corporation.servicedeskbe.ticket.dto;

import com.corporation.servicedeskbe.common.enums.HistoryActionType;

import java.time.Instant;

public record TicketHistoryResponse(
        Long id,
        Long ticketId,
        Long changedById,
        String changedByName,
        HistoryActionType actionType,
        String fieldName,
        String oldValue,
        String newValue,
        String note,
        Instant createdAt
) {}
