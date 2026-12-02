package com.corporation.servicedeskbe.ticket.dto;

import java.time.Instant;

public record CommentResponse(
        Long id,
        Long ticketId,
        Long userId,
        String authorName,
        String content,
        boolean internal,
        boolean deleted,
        Instant createdAt,
        Instant updatedAt
) {}