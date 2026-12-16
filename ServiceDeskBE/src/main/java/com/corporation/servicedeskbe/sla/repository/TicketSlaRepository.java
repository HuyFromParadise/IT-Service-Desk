package com.corporation.servicedeskbe.sla.repository;

import com.corporation.servicedeskbe.sla.entity.TicketSla;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface TicketSlaRepository extends JpaRepository<TicketSla, Long> {
    Optional<TicketSla> findByTicketId(Long ticketId);

    // 1. Unresponded tickets where firstResponseDueAt is either approaching or past due
    @Query("""
        SELECT s FROM TicketSla s
        JOIN FETCH s.policy
        JOIN FETCH s.ticket t
        LEFT JOIN FETCH t.assignedTo
        LEFT JOIN FETCH t.department
        WHERE s.firstRespondedAt IS NULL
          AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED')
          AND s.firstResponseDueAt <= :threshold
    """)
    List<TicketSla> findPendingFirstResponseUpTo(@Param("threshold") Instant threshold);

    // 2. Unresolved tickets where resolutionDueAt is either approaching or past due
    @Query("""
        SELECT s FROM TicketSla s
        JOIN FETCH s.policy
        JOIN FETCH s.ticket t
        LEFT JOIN FETCH t.assignedTo
        LEFT JOIN FETCH t.department
        WHERE s.resolvedAt IS NULL
          AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED')
          AND s.resolutionDueAt <= :threshold
    """)
    List<TicketSla> findPendingResolutionUpTo(@Param("threshold") Instant threshold);

    interface SlaComplianceProjection {
        long getTotalTracked();
        long getResponseMet();
        long getResponseBreached();
        long getResolutionMet();
        long getResolutionBreached();
    }

    @Query("""
        SELECT
            COUNT(s.id) AS totalTracked,
            COALESCE(SUM(CASE WHEN s.firstRespondedAt IS NOT NULL AND s.responseBreached = false THEN 1L ELSE 0L END), 0L) AS responseMet,
            COALESCE(SUM(CASE WHEN s.responseBreached = true OR (s.firstRespondedAt IS NULL AND s.firstResponseDueAt < :now) THEN 1L ELSE 0L END), 0L) AS responseBreached,
            COALESCE(SUM(CASE WHEN s.resolvedAt IS NOT NULL AND s.resolutionBreached = false THEN 1L ELSE 0L END), 0L) AS resolutionMet,
            COALESCE(SUM(CASE WHEN s.resolutionBreached = true OR (s.resolvedAt IS NULL AND s.resolutionDueAt < :now) THEN 1L ELSE 0L END), 0L) AS resolutionBreached
        FROM TicketSla s
    """)
    SlaComplianceProjection computeSlaCompliance(@Param("now") Instant now);

    @Query("""
        SELECT
            COUNT(s.id) AS totalTracked,
            COALESCE(SUM(CASE WHEN s.firstRespondedAt IS NOT NULL AND s.responseBreached = false THEN 1L ELSE 0L END), 0L) AS responseMet,
            COALESCE(SUM(CASE WHEN s.responseBreached = true OR (s.firstRespondedAt IS NULL AND s.firstResponseDueAt < :now) THEN 1L ELSE 0L END), 0L) AS responseBreached,
            COALESCE(SUM(CASE WHEN s.resolvedAt IS NOT NULL AND s.resolutionBreached = false THEN 1L ELSE 0L END), 0L) AS resolutionMet,
            COALESCE(SUM(CASE WHEN s.resolutionBreached = true OR (s.resolvedAt IS NULL AND s.resolutionDueAt < :now) THEN 1L ELSE 0L END), 0L) AS resolutionBreached
        FROM TicketSla s
        WHERE s.ticket.department.id = :departmentId
    """)
    SlaComplianceProjection computeSlaComplianceByDepartment(@Param("departmentId") Long departmentId, @Param("now") Instant now);
}
