package com.corporation.servicedeskbe.sla.service;

import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.sla.entity.SlaPolicy;
import com.corporation.servicedeskbe.sla.entity.TicketSla;
import com.corporation.servicedeskbe.sla.repository.SlaPolicyRepository;
import com.corporation.servicedeskbe.sla.repository.TicketSlaRepository;
import com.corporation.servicedeskbe.sla.utils.SlaDeadlineCalculator;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class SlaService {

    private final SlaPolicyRepository slaPolicyRepository;
    private final TicketSlaRepository ticketSlaRepository;
    private final SlaDeadlineCalculator deadlineCalculator;

    /** Step 7.3.1: Initialize SLA when a ticket is created */
    @Transactional
    public TicketSla initializeTicketSla(Ticket ticket) {
        SlaPolicy policy = slaPolicyRepository.findByPriorityAndActiveTrue(ticket.getPriority())
                .orElseThrow(() -> new IllegalStateException(
                        "No active SLA policy found for priority: " + ticket.getPriority()));

        // CRITICAL tickets run 24/7; standard priorities respect business hours & holidays
        boolean respectBusinessHours = ticket.getPriority() != TicketPriority.CRITICAL;
        Instant baseTime = ticket.getCreatedAt() != null ? ticket.getCreatedAt() : Instant.now();

        Instant responseDue = deadlineCalculator.calculateDeadline(
                baseTime, policy.getFirstResponseMinutes(), respectBusinessHours);
        Instant resolutionDue = deadlineCalculator.calculateDeadline(
                baseTime, policy.getResolutionMinutes(), respectBusinessHours);

        TicketSla ticketSla = TicketSla.builder()
                .ticket(ticket)
                .policy(policy)
                .firstResponseDueAt(responseDue)
                .resolutionDueAt(resolutionDue)
                .build();

        ticket.setSlaDueAt(resolutionDue);
        return ticketSlaRepository.save(ticketSla);
    }

    /** Step 7.3.2: Record agent's first response (called on first public agent comment or IN_PROGRESS start) */
    @Transactional
    public void recordFirstResponse(Long ticketId, Instant respondedAt) {
        ticketSlaRepository.findByTicketId(ticketId).ifPresent(sla -> {
            if (sla.getFirstRespondedAt() != null) {
                return; // Idempotent: only the FIRST agent response counts
            }
            Instant timestamp = respondedAt != null ? respondedAt : Instant.now();
            sla.setFirstRespondedAt(timestamp);
            sla.setResponseBreached(timestamp.isAfter(sla.getFirstResponseDueAt()));
            ticketSlaRepository.save(sla);
        });
    }

    /** Step 7.3.3: Record ticket resolution and evaluate resolution SLA */
    @Transactional
    public void recordResolution(Long ticketId, Instant resolvedAt) {
        ticketSlaRepository.findByTicketId(ticketId).ifPresent(sla -> {
            Instant timestamp = resolvedAt != null ? resolvedAt : Instant.now();
            sla.setResolvedAt(timestamp);
            sla.setResolutionBreached(timestamp.isAfter(sla.getResolutionDueAt()));
            ticketSlaRepository.save(sla);
        });
    }

    /** Recalculate deadlines if priority changes while ticket is still active */
    @Transactional
    public void recalculateOnPriorityChange(Ticket ticket) {
        ticketSlaRepository.findByTicketId(ticket.getId()).ifPresent(sla -> {
            SlaPolicy newPolicy = slaPolicyRepository.findByPriorityAndActiveTrue(ticket.getPriority())
                    .orElseThrow(() -> new IllegalStateException(
                            "No active SLA policy found for priority: " + ticket.getPriority()));

            boolean respectBusinessHours = ticket.getPriority() != TicketPriority.CRITICAL;
            Instant baseTime = ticket.getCreatedAt();

            sla.setPolicy(newPolicy);
            if (sla.getFirstRespondedAt() == null) {
                sla.setFirstResponseDueAt(deadlineCalculator.calculateDeadline(
                        baseTime, newPolicy.getFirstResponseMinutes(), respectBusinessHours));
                sla.setResponseBreached(Instant.now().isAfter(sla.getFirstResponseDueAt()));
                sla.setResponseWarningSent(false);
            }
            if (sla.getResolvedAt() == null) {
                Instant newResolutionDue = deadlineCalculator.calculateDeadline(
                        baseTime, newPolicy.getResolutionMinutes(), respectBusinessHours);
                sla.setResolutionDueAt(newResolutionDue);
                sla.setResolutionBreached(Instant.now().isAfter(newResolutionDue));
                sla.setResolutionWarningSent(false);
                ticket.setSlaDueAt(newResolutionDue);
            }
            ticketSlaRepository.save(sla);
        });
    }
}