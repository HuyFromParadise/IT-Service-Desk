package com.corporation.servicedeskbe.sla.repository;

import com.corporation.servicedeskbe.sla.entity.TicketSla;
import io.lettuce.core.dynamic.annotation.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface TicketSlaRepository extends JpaRepository<TicketSla, Long> {
    Optional<TicketSla> findByTicketId(Long ticketId);

    // 1. Unresponded tickets where firstResponseDueAt is either approaching or past due
    @Query("""
        SELECT s FROM TicketSla s
        JOIN FETCH s.ticket t
        WHERE s.firstRespondedAt IS NULL
          AND t.status NOT IN ('RESOLVED', 'CLOSED')
          AND s.firstResponseDueAt <= :threshold
    """)
    List<TicketSla> findPendingFirstResponseUpTo(@Param("threshold") Instant threshold);

    // 2. Unresolved tickets where resolutionDueAt is either approaching or past due
    @Query("""
        SELECT s FROM TicketSla s
        JOIN FETCH s.ticket t
        WHERE s.resolvedAt IS NULL
          AND t.status NOT IN ('RESOLVED', 'CLOSED')
          AND s.resolutionDueAt <= :threshold
    """)
    List<TicketSla> findPendingResolutionUpTo(@Param("threshold") Instant threshold);
}
