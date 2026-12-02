package com.corporation.servicedeskbe.ticket.repository;

import com.corporation.servicedeskbe.ticket.entity.TicketComment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface TicketCommentRepository extends JpaRepository<TicketComment, Long> {
    List<TicketComment> findByTicketIdOrderByCreatedAtAsc(Long ticketId);
    List<TicketComment> findByTicketIdAndInternalFalseOrderByCreatedAtAsc(Long ticketId);
    boolean existsByTicketIdAndCreatedAtAfterAndDeletedFalse(Long ticketId, Instant createdAtAfter);
}
