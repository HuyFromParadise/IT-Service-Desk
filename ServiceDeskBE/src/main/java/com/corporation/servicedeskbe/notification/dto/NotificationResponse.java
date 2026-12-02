package com.corporation.servicedeskbe.notification.dto;

import com.corporation.servicedeskbe.common.enums.NotificationType;

import java.time.Instant;

public record NotificationResponse(
        Long id,
        Long userId,
        Long ticketId,
        String ticketNumber,
        String title,
        String message,
        NotificationType type,
        boolean isRead,
        Instant createdAt
) {}
