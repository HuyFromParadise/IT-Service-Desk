package com.corporation.servicedeskbe.dashboard.dto;

public record SlaComplianceDto(
        long totalTrackedTickets,
        long responseMetCount,
        long responseBreachedCount,
        double responseComplianceRate,
        long resolutionMetCount,
        long resolutionBreachedCount,
        double resolutionComplianceRate
) {}
