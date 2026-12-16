package com.corporation.servicedeskbe.sla.scheduler;

import com.corporation.servicedeskbe.common.enums.NotificationType;
import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.notification.repository.NotificationRepository;
import com.corporation.servicedeskbe.notification.service.NotificationService;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Component
@RequiredArgsConstructor
public class SlaWarningScheduler {

    private final TicketRepository ticketRepository;
    private final NotificationRepository notificationRepository;
    private final NotificationService notificationService;

    // Superseded by SlaMonitorScheduler (which tracks both response and resolution warnings/breaches via TicketSla)
    @Transactional
    public void checkApproachingSlaDeadlines() {
        Instant now = Instant.now();
        Instant warningThreshold = now.plus(Duration.ofHours(2));

        List<Ticket> atRiskTickets = ticketRepository.findAtRiskUnresolvedTickets(List.of(TicketStatus.NEW, TicketStatus.OPEN, TicketStatus.IN_PROGRESS),now, warningThreshold);

        for (Ticket ticket : atRiskTickets) {
            Long recipientId = ticket.getAssignedTo() != null ? ticket.getAssignedTo().getId() : null;
            if (recipientId == null) continue;

            // Avoid duplicate SLA warnings for the same ticket
            boolean alreadyNotified = notificationRepository.existsByTicketIdAndType(
                    ticket.getId(), NotificationType.SLA_WARNING);
            if (alreadyNotified) continue;

            notificationService.notifyUser(
                    recipientId,
                    ticket.getId(),
                    "SLA Deadline Approaching: " + ticket.getTicketNumber(),
                    "Ticket \"" + ticket.getTitle() + "\" is due at " + ticket.getSlaDueAt(),
                    NotificationType.SLA_WARNING
            );
        }
    }
}