package com.corporation.servicedeskbe.ticket.dto;

import jakarta.validation.constraints.NotNull;

public record AssignTicketRequest(
        @NotNull Long agentId,
        String note
) {}
