package com.corporation.servicedeskbe.ticket.repository;

import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import io.lettuce.core.dynamic.annotation.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface TicketRepository extends JpaRepository<Ticket, Long>, JpaSpecificationExecutor<Ticket> {
    Optional<Ticket> findByTicketNumber(String ticketNumber);
    boolean existsByDepartmentId(Long departmentId);

    @Query("""
        SELECT t FROM Ticket t
        LEFT JOIN FETCH t.assignedTo
        WHERE t.status IN :unresolvedStatuses
        AND t.slaDueAt IS NOT NULL
        AND t.slaDueAt > :now
        AND t.slaDueAt <= :warningThreshold
        """)
    List<Ticket> findAtRiskUnresolvedTickets(@Param("unresolvedStatuses") Collection<TicketStatus> unresolvedStatuses, @Param("now") Instant now, @Param("warningThreshold") Instant warningThreshold);

}
