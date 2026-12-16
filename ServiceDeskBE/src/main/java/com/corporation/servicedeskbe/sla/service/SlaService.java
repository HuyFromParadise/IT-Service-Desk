package com.corporation.servicedeskbe.sla.service;

import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.sla.dto.SlaPolicyRequest;
import com.corporation.servicedeskbe.sla.dto.SlaPolicyResponse;
import com.corporation.servicedeskbe.sla.entity.SlaPolicy;
import com.corporation.servicedeskbe.sla.entity.TicketSla;
import com.corporation.servicedeskbe.sla.repository.SlaPolicyRepository;
import com.corporation.servicedeskbe.sla.repository.TicketSlaRepository;
import com.corporation.servicedeskbe.sla.utils.SlaDeadlineCalculator;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class SlaService {

    private final SlaPolicyRepository slaPolicyRepository;
    private final TicketSlaRepository ticketSlaRepository;
    private final SlaDeadlineCalculator deadlineCalculator;

    @Cacheable(value = "slaPolicies", key = "'all'")
    @Transactional(readOnly = true)
    public List<SlaPolicyResponse> getAllPolicies() {
        return slaPolicyRepository.findAll().stream()
                .map(this::toPolicyResponse)
                .toList();
    }

    @CacheEvict(value = "slaPolicies", allEntries = true)
    @Transactional
    public SlaPolicyResponse createOrUpdatePolicy(SlaPolicyRequest request) {
        validatePolicyDurations(request);

        SlaPolicy policy = slaPolicyRepository.findByPriority(request.priority())
                .orElseGet(SlaPolicy::new);

        policy.setName(request.name().trim());
        policy.setPriority(request.priority());
        policy.setFirstResponseMinutes(request.firstResponseMinutes());
        policy.setResolutionMinutes(request.resolutionMinutes());
        policy.setActive(request.active() == null || request.active());

        return toPolicyResponse(slaPolicyRepository.save(policy));
    }

    @CacheEvict(value = "slaPolicies", allEntries = true)
    @Transactional
    public SlaPolicyResponse updatePolicy(Long id, SlaPolicyRequest request) {
        validatePolicyDurations(request);

        SlaPolicy policy = slaPolicyRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SLA policy not found with id: " + id));

        slaPolicyRepository.findByPriority(request.priority()).ifPresent(existing -> {
            if (!existing.getId().equals(id)) {
                throw new IllegalArgumentException("Another SLA policy already exists for priority: " + request.priority());
            }
        });

        policy.setName(request.name().trim());
        policy.setPriority(request.priority());
        policy.setFirstResponseMinutes(request.firstResponseMinutes());
        policy.setResolutionMinutes(request.resolutionMinutes());
        if (request.active() != null) {
            policy.setActive(request.active());
        }

        return toPolicyResponse(slaPolicyRepository.save(policy));
    }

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

    /** Clear resolution timestamp if a resolved ticket is reopened */
    @Transactional
    public void clearResolutionOnReopen(Long ticketId) {
        ticketSlaRepository.findByTicketId(ticketId).ifPresent(sla -> {
            sla.setResolvedAt(null);
            sla.setResolutionBreached(Instant.now().isAfter(sla.getResolutionDueAt()));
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
            Instant baseTime = ticket.getCreatedAt() != null ? ticket.getCreatedAt() : Instant.now();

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

    private void validatePolicyDurations(SlaPolicyRequest request) {
        if (request.resolutionMinutes() < request.firstResponseMinutes()) {
            throw new IllegalArgumentException("Resolution minutes must be greater than or equal to first response minutes");
        }
    }

    private SlaPolicyResponse toPolicyResponse(SlaPolicy p) {
        return new SlaPolicyResponse(
                p.getId(),
                p.getName(),
                p.getPriority(),
                p.getFirstResponseMinutes(),
                p.getResolutionMinutes(),
                p.isActive(),
                p.getCreatedAt(),
                p.getUpdatedAt()
        );
    }
}
