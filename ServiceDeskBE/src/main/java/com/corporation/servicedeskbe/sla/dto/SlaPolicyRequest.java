package com.corporation.servicedeskbe.sla.dto;

import com.corporation.servicedeskbe.common.enums.TicketPriority;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SlaPolicyRequest(
        @NotBlank @Size(max = 100) String name,
        @NotNull TicketPriority priority,
        @Min(1) int firstResponseMinutes,
        @Min(1) int resolutionMinutes,
        Boolean active
) {}
