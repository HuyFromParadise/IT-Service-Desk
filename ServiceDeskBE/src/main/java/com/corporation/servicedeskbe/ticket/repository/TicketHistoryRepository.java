package com.corporation.servicedeskbe.ticket.repository;

import com.corporation.servicedeskbe.dashboard.dto.RecentActivityDto;
import com.corporation.servicedeskbe.ticket.entity.TicketHistory;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface TicketHistoryRepository extends JpaRepository<TicketHistory, Long> {
    List<TicketHistory> findByTicketIdOrderByCreatedAtAsc(Long ticketId);

    @Query("""
        SELECT new com.corporation.servicedeskbe.dashboard.dto.RecentActivityDto(
            h.id,
            t.id,
            t.ticketNumber,
            t.title,
            h.actionType,
            h.fieldName,
            h.oldValue,
            h.newValue,
            u.fullName,
            h.createdAt
        )
        FROM TicketHistory h
        JOIN h.ticket t
        JOIN h.changedBy u
        WHERE t.createdBy.id = :employeeId
        ORDER BY h.createdAt DESC
    """)
    List<RecentActivityDto> findRecentActivityForEmployee(@Param("employeeId") Long employeeId, Pageable pageable);
}
