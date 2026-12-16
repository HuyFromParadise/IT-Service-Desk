package com.corporation.servicedeskbe.ticket.dto;

import java.time.Instant;

public record CategoryResponse(
        Long id,
        String name,
        String description,
        Long defaultDepartmentId,
        String defaultDepartmentName,
        boolean active,
        Instant createdAt
) {}
