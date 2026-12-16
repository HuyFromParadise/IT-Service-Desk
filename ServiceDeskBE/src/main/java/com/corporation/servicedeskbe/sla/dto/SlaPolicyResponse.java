package com.corporation.servicedeskbe.sla.dto;

import com.corporation.servicedeskbe.common.enums.TicketPriority;

import java.time.Instant;

public record SlaPolicyResponse(
        Long id,
        String name,
        TicketPriority priority,
        int firstResponseMinutes,
        int resolutionMinutes,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {}
