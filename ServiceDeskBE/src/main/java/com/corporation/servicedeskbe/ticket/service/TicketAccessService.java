package com.corporation.servicedeskbe.ticket.service;

import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class TicketAccessService {

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;

    public Ticket getAuthorizedTicket(Long ticketId, User currentUser) {
        Ticket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Ticket not found with id: " + ticketId));

        if (!isAuthorizedParticipant(ticket, currentUser)) {
            throw new AccessDeniedException("You are not an authorized participant on this ticket");
        }
        return ticket;
    }

    public boolean isAuthorizedParticipant(Ticket ticket, User currentUser) {
        if (currentUser.hasRole("ADMIN")) return true;
        if (ticket.getCreatedBy().getId().equals(currentUser.getId())) return true;
        if (currentUser.hasRole("AGENT") && ticket.getAssignedTo() != null
                && ticket.getAssignedTo().getId().equals(currentUser.getId())) return true;
        if (currentUser.hasRole("MANAGER") && ticket.getDepartment() != null) {
            Long managerDeptId = userRepository.findById(currentUser.getId())
                    .map(u -> u.getDepartment() != null ? u.getDepartment().getId() : null)
                    .orElse(null);
            return managerDeptId != null && managerDeptId.equals(ticket.getDepartment().getId());
        }
        return false;
    }
}