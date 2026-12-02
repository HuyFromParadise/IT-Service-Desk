package com.corporation.servicedeskbe.dashboard.dto;

import com.corporation.servicedeskbe.common.enums.HistoryActionType;

import java.time.Instant;

public record RecentActivityDto(
        Long historyId,
        Long ticketId,
        String ticketNumber,
        String ticketTitle,
        HistoryActionType actionType,
        String fieldName,
        String oldValue,
        String newValue,
        String changedByName,
        Instant createdAt
) {}
