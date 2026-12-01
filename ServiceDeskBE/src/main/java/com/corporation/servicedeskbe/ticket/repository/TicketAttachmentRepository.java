package com.corporation.servicedeskbe.ticket.repository;

import com.corporation.servicedeskbe.ticket.entity.TicketAttachment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TicketAttachmentRepository extends JpaRepository<TicketAttachment, Long> {
    List<TicketAttachment> findAllByTicketIdOrderByCreatedAtAsc(Long ticketId);
}
