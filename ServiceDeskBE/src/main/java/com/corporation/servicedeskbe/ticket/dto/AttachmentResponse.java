package com.corporation.servicedeskbe.ticket.dto;

import java.time.Instant;

public record AttachmentResponse(
        Long id,
        Long ticketId,
        Long uploadedById,
        String uploadedByName,
        String fileName,
        String fileType,
        long fileSize,
        Instant createdAt
) {}
