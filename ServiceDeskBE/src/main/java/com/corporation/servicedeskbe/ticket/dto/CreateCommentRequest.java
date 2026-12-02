package com.corporation.servicedeskbe.ticket.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateCommentRequest(
        @NotBlank @Size(max = 5000) String content,
        boolean internal // Ignored/forced false if author is ROLE_EMPLOYEE
) {}