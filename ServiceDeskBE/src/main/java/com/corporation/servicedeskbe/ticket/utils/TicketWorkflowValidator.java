package com.corporation.servicedeskbe.ticket.utils;

import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.user.entity.User;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.Set;

@Component
public class TicketWorkflowValidator {

    private static final Map<TicketStatus, Set<TicketStatus>> ALLOWED_TRANSITIONS = Map.of(
            TicketStatus.NEW,                  Set.of(TicketStatus.OPEN, TicketStatus.CANCELLED),
            TicketStatus.OPEN,                 Set.of(TicketStatus.IN_PROGRESS, TicketStatus.CANCELLED),
            TicketStatus.IN_PROGRESS,          Set.of(TicketStatus.WAITING_FOR_EMPLOYEE, TicketStatus.RESOLVED, TicketStatus.CANCELLED),
            TicketStatus.WAITING_FOR_EMPLOYEE, Set.of(TicketStatus.IN_PROGRESS, TicketStatus.CANCELLED),
            TicketStatus.RESOLVED,             Set.of(TicketStatus.CLOSED, TicketStatus.REOPENED),
            TicketStatus.REOPENED,             Set.of(TicketStatus.OPEN, TicketStatus.IN_PROGRESS, TicketStatus.CANCELLED),
            TicketStatus.CLOSED,               Set.of(),
            TicketStatus.CANCELLED,            Set.of()
    );

    public void validateTransition(Ticket ticket, TicketStatus targetStatus, String note, User actor) {
        TicketStatus current = ticket.getStatus();

        // Terminal tickets cannot be modified
        if (current == TicketStatus.CLOSED || current == TicketStatus.CANCELLED) {
            throw new IllegalStateException("Terminal tickets (" + current + ") cannot be modified through workflow operations");
        }

        if (current == targetStatus) {
            throw new IllegalArgumentException("Ticket is already in status: " + targetStatus);
        }

        Set<TicketStatus> allowed = ALLOWED_TRANSITIONS.getOrDefault(current, Set.of());
        if (!allowed.contains(targetStatus)) {
            throw new IllegalStateException(
                    String.format("Invalid status transition from %s to %s", current, targetStatus)
            );
        }

        boolean isCreator = ticket.getCreatedBy().getId().equals(actor.getId());
        boolean isAssignedAgent = ticket.getAssignedTo() != null
                && ticket.getAssignedTo().getId().equals(actor.getId());
        boolean isManagerOrAdmin = actor.hasRole("MANAGER") || actor.hasRole("ADMIN");

        // Role-specific transition permissions
        switch (targetStatus) {
            case OPEN -> {
                if (!isManagerOrAdmin) {
                    throw new AccessDeniedException("Only a Manager or Admin can move a ticket to OPEN");
                }
                if (ticket.getAssignedTo() == null) {
                    throw new IllegalStateException("Ticket must be assigned to an agent before moving to OPEN");
                }
            }
            case IN_PROGRESS -> {
                if (current == TicketStatus.WAITING_FOR_EMPLOYEE) {
                    if (!isCreator && !isAssignedAgent && !isManagerOrAdmin) {
                        throw new AccessDeniedException("Only the ticket creator or assigned agent can resume this ticket");
                    }
                } else if (!isAssignedAgent && !isManagerOrAdmin) {
                    throw new AccessDeniedException("Only the assigned agent or manager can start work on this ticket");
                }
            }
            case WAITING_FOR_EMPLOYEE -> {
                if (!isAssignedAgent && !isManagerOrAdmin) {
                    throw new AccessDeniedException("Only the assigned agent can request information from the employee");
                }
                if (note == null || note.isBlank()) {
                    throw new IllegalArgumentException("A note explaining what information is needed is required");
                }
            }
            case RESOLVED -> {
                if (!isAssignedAgent && !isManagerOrAdmin) {
                    throw new AccessDeniedException("Only the assigned agent or manager can resolve this ticket");
                }
                if (ticket.getAssignedTo() == null) {
                    throw new IllegalStateException("Ticket cannot be resolved without an assigned agent");
                }
                if (note == null || note.isBlank()) {
                    throw new IllegalArgumentException("A resolution note is required before resolving a ticket");
                }
            }
            case CLOSED, REOPENED -> {
                if (!isCreator && !isManagerOrAdmin) {
                    throw new AccessDeniedException("Only the ticket creator or an authorized manager can close or reopen this ticket");
                }
                if (targetStatus == TicketStatus.REOPENED && (note == null || note.isBlank())) {
                    throw new IllegalArgumentException("A reason is required when reopening a ticket");
                }
            }
            case CANCELLED -> {
                boolean creatorCanCancel = isCreator && (current == TicketStatus.NEW || current == TicketStatus.OPEN);
                if (!isManagerOrAdmin && !creatorCanCancel) {
                    throw new AccessDeniedException("Only a Manager/Admin or the requester (before work starts) can cancel this ticket");
                }
                if (note == null || note.isBlank()) {
                    throw new IllegalArgumentException("A cancellation reason is required");
                }
            }
            default -> throw new IllegalStateException("Unsupported target status: " + targetStatus);
        }
    }
}
