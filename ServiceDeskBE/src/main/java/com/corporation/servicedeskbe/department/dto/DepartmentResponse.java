package com.corporation.servicedeskbe.department.dto;

import java.time.Instant;

public record DepartmentResponse(
        Long id,
        String name,
        String description,
        long userCount,
        Instant createdAt,
        Instant updatedAt
) {}