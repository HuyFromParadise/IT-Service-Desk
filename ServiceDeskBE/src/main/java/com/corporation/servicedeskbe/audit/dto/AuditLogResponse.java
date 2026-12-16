package com.corporation.servicedeskbe.audit.dto;

import java.time.Instant;

public record AuditLogResponse(
        Long id,
        Long userId,
        String action,
        String entityType,
        Long entityId,
        String oldValue,
        String newValue,
        String ipAddress,
        Instant createdAt
) {}
