package com.corporation.servicedeskbe.ticket.dto;

import com.corporation.servicedeskbe.common.enums.TicketPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateTicketRequest(
        @NotBlank @Size(max = 200) String title,
        @NotBlank String description,
        @NotNull Long categoryId,
        TicketPriority priority // Optional; defaults to MEDIUM
) {}