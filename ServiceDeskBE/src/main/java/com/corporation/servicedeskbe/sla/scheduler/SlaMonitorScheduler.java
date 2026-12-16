package com.corporation.servicedeskbe.sla.scheduler;

import com.corporation.servicedeskbe.common.enums.NotificationType;
import com.corporation.servicedeskbe.common.enums.RoleName;
import com.corporation.servicedeskbe.common.enums.UserStatus;
import com.corporation.servicedeskbe.notification.service.NotificationService;
import com.corporation.servicedeskbe.sla.entity.TicketSla;
import com.corporation.servicedeskbe.sla.repository.TicketSlaRepository;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Slf4j
@Component
@RequiredArgsConstructor
public class SlaMonitorScheduler {

    private final TicketSlaRepository ticketSlaRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void checkOverdueTickets() {
        Instant now = Instant.now();
        // Query window covers any SLA due within the next 12 hours (covers max 25% warning window of 48h/72h policies)
        Instant lookaheadThreshold = now.plus(Duration.ofHours(18));

        processFirstResponseSlas(now, lookaheadThreshold);
        processResolutionSlas(now, lookaheadThreshold);
    }

    private void processFirstResponseSlas(Instant now, Instant lookaheadThreshold) {
        List<TicketSla> candidates = ticketSlaRepository.findPendingFirstResponseUpTo(lookaheadThreshold);

        for (TicketSla sla : candidates) {
            Ticket ticket = sla.getTicket();
            boolean dirty = false;

            // 1. Check BREACH
            if (now.isAfter(sla.getFirstResponseDueAt())) {
                if (!sla.isResponseBreached()) {
                    sla.setResponseBreached(true);
                    dirty = true;
                }
                if (!sla.isResponseBreachNotified()) {
                    notifyStakeholders(
                            ticket,
                            true,
                            "SLA First Response Breached: " + ticket.getTicketNumber(),
                            "Ticket \"" + ticket.getTitle() + "\" missed its first response deadline (" + sla.getFirstResponseDueAt() + ")."
                    );
                    sla.setResponseBreachNotified(true);
                    dirty = true;
                }
            }
            // 2. Check APPROACHING DEADLINE (within 25% of policy window, minimum 5 minutes)
            else if (!sla.isResponseWarningSent()) {
                Duration warningWindow = calculateWarningWindow(sla.getPolicy().getFirstResponseMinutes());
                if (!now.plus(warningWindow).isBefore(sla.getFirstResponseDueAt())) {
                    notifyStakeholders(
                            ticket,
                            false,
                            "SLA First Response Due Soon: " + ticket.getTicketNumber(),
                            "First response for \"" + ticket.getTitle() + "\" is due at " + sla.getFirstResponseDueAt() + "."
                    );
                    sla.setResponseWarningSent(true);
                    dirty = true;
                }
            }

            if (dirty) {
                ticketSlaRepository.save(sla);
            }
        }
    }

    private void processResolutionSlas(Instant now, Instant lookaheadThreshold) {
        List<TicketSla> candidates = ticketSlaRepository.findPendingResolutionUpTo(lookaheadThreshold);

        for (TicketSla sla : candidates) {
            Ticket ticket = sla.getTicket();
            boolean dirty = false;

            // 1. Check BREACH
            if (now.isAfter(sla.getResolutionDueAt())) {
                if (!sla.isResolutionBreached()) {
                    sla.setResolutionBreached(true);
                    dirty = true;
                }
                if (!sla.isResolutionBreachNotified()) {
                    notifyStakeholders(
                            ticket,
                            true,
                            "SLA Resolution Breached: " + ticket.getTicketNumber(),
                            "Ticket \"" + ticket.getTitle() + "\" exceeded its resolution deadline (" + sla.getResolutionDueAt() + ")."
                    );
                    sla.setResolutionBreachNotified(true);
                    dirty = true;
                }
            }
            // 2. Check APPROACHING DEADLINE (within 25% of policy window)
            else if (!sla.isResolutionWarningSent()) {
                Duration warningWindow = calculateWarningWindow(sla.getPolicy().getResolutionMinutes());
                if (!now.plus(warningWindow).isBefore(sla.getResolutionDueAt())) {
                    notifyStakeholders(
                            ticket,
                            false,
                            "SLA Resolution Deadline Approaching: " + ticket.getTicketNumber(),
                            "Ticket \"" + ticket.getTitle() + "\" must be resolved before " + sla.getResolutionDueAt() + "."
                    );
                    sla.setResolutionWarningSent(true);
                    dirty = true;
                }
            }

            if (dirty) {
                ticketSlaRepository.save(sla);
            }
        }
    }

    private Duration calculateWarningWindow(int policyMinutes) {
        long warnMinutes = Math.max(5L, Math.round(policyMinutes * 0.25));
        return Duration.ofMinutes(warnMinutes);
    }

    private void notifyStakeholders(Ticket ticket, boolean escalateToManagers, String title, String message) {
        Set<Long> recipientIds = new LinkedHashSet<>();

        if (ticket.getAssignedTo() != null && ticket.getAssignedTo().getStatus() == UserStatus.ACTIVE) {
            recipientIds.add(ticket.getAssignedTo().getId());
        }

        // Notify department managers if ticket is unassigned or if SLA is already breached
        if ((recipientIds.isEmpty() || escalateToManagers) && ticket.getDepartment() != null) {
            userRepository.findAgentsByDepartment(ticket.getDepartment().getId(), RoleName.ROLE_MANAGER, true)
                    .forEach(manager -> recipientIds.add(manager.getId()));
        }

        NotificationType notificationType = escalateToManagers
                ? NotificationType.SLA_BREACHED
                : NotificationType.SLA_WARNING;

        for (Long userId : recipientIds) {
            notificationService.notifyUser(
                    userId,
                    ticket.getId(),
                    title,
                    message,
                    notificationType
            );
        }
    }
}