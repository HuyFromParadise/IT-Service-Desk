package com.corporation.servicedeskbe.ticket.service;

import com.corporation.servicedeskbe.common.enums.HistoryActionType;
import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.common.enums.UserStatus;
import com.corporation.servicedeskbe.ticket.dto.*;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.ticket.entity.TicketCategory;
import com.corporation.servicedeskbe.ticket.entity.TicketHistory;
import com.corporation.servicedeskbe.ticket.repository.TicketCategoryRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketHistoryRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import com.corporation.servicedeskbe.ticket.utils.TicketSpecification;
import com.corporation.servicedeskbe.ticket.utils.TicketWorkflowValidator;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.UUID;


@Service
@RequiredArgsConstructor
public class TicketService {

    private final TicketRepository ticketRepository;
    private final TicketCategoryRepository categoryRepository;
    private final TicketHistoryRepository historyRepository;
    private final UserRepository userRepository;
    private final TicketWorkflowValidator workflowValidator;

    @Transactional
    public TicketResponse createTicket(CreateTicketRequest request, User currentUser) {
        User creator = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new IllegalArgumentException("Creator not found"));

        TicketCategory category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Category not found"));

        TicketPriority priority = request.priority() != null ? request.priority() : TicketPriority.MEDIUM;

        Ticket ticket = Ticket.builder()
                .ticketNumber(generateTicketNumber())
                .title(request.title().trim())
                .description(request.description().trim())
                .category(category)
                .priority(priority)
                .status(TicketStatus.NEW)
                .createdBy(creator)
                .department(category.getDefaultDepartment())
                .slaDueAt(calculateSlaDeadline(priority))
                .build();

        Ticket saved = ticketRepository.save(ticket);
        recordHistory(saved, creator, HistoryActionType.CREATED, "status", null, TicketStatus.NEW.name(), "Ticket created");

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public Page<TicketResponse> searchTickets(TicketFilterRequest filter, Pageable pageable, User currentUser) {
        Long managerDeptId = resolveManagerDepartmentId(currentUser);
        Specification<Ticket> spec = TicketSpecification.withFiltersAndRoleScope(filter, currentUser, managerDeptId);
        return ticketRepository.findAll(spec, pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public TicketResponse getTicketById(Long id, User currentUser) {
        Ticket ticket = findTicketOrThrow(id);
        verifyCanViewTicket(ticket, currentUser);
        return toResponse(ticket);
    }

    @Transactional
    public TicketResponse updateTicket(Long id, UpdateTicketRequest request, User currentUser) {
        Ticket ticket = findTicketOrThrow(id);
        ensureNotClosed(ticket); // Rule 8

        boolean isCreator = ticket.getCreatedBy().getId().equals(currentUser.getId());
        boolean isPrivileged = currentUser.hasRole("ADMIN") || isManagerOfTicketDepartment(ticket, currentUser);
        if (!isCreator && !isPrivileged) {
            throw new AccessDeniedException("Only the ticket creator or authorized manager can edit ticket details");
        }

        // Employees can only edit details before work begins (NEW or OPEN)
        if (isCreator && !isPrivileged
                && ticket.getStatus() != TicketStatus.NEW && ticket.getStatus() != TicketStatus.OPEN) {
            throw new IllegalStateException("Ticket details cannot be edited once work is in progress");
        }

        TicketCategory category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new IllegalArgumentException("Category not found"));

        ticket.setTitle(request.title().trim());
        ticket.setDescription(request.description().trim());
        if (!ticket.getCategory().getId().equals(category.getId())) {
            String oldCat = ticket.getCategory().getName();
            ticket.setCategory(category);
            recordHistory(ticket, currentUser, HistoryActionType.CATEGORY_CHANGED, "category", oldCat, category.getName(), null);
        }

        return toResponse(ticketRepository.save(ticket));
    }

    @Transactional
    public TicketResponse assignAgent(Long id, AssignTicketRequest request, User currentUser) {
        Ticket ticket = findTicketOrThrow(id);
        ensureNotClosed(ticket); // Rule 8

        // Rule 3: Only ADMIN or MANAGER of the ticket's department can assign
        if (!currentUser.hasRole("ADMIN") && !isManagerOfTicketDepartment(ticket, currentUser)) {
            throw new AccessDeniedException("Only an Admin or the department Manager can assign tickets");
        }

        // Rule 4: Cannot assign to inactive or non-agent users
        User agent = userRepository.findById(request.agentId())
                .orElseThrow(() -> new IllegalArgumentException("Agent not found"));
        if (!agent.hasRole("AGENT")) {
            throw new IllegalArgumentException("Target user does not have the AGENT role");
        }
        if (agent.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("Cannot assign ticket to an inactive or locked agent");
        }

        if (ticket.getDepartment() != null && agent.getDepartment() != null
                && !ticket.getDepartment().getId().equals(agent.getDepartment().getId())) {
            throw new IllegalArgumentException("Agent does not belong to the ticket's assigned department");
        }

        String previousAssignee = ticket.getAssignedTo() != null ? ticket.getAssignedTo().getFullName() : "Unassigned";
        HistoryActionType action = ticket.getAssignedTo() == null
                ? HistoryActionType.ASSIGNED : HistoryActionType.REASSIGNED;

        ticket.setAssignedTo(agent);

        // Automatically transition NEW -> OPEN upon first assignment
        if (ticket.getStatus() == TicketStatus.NEW) {
            ticket.setStatus(TicketStatus.OPEN);
            recordHistory(ticket, currentUser, HistoryActionType.STATUS_CHANGED,
                    "status", TicketStatus.NEW.name(), TicketStatus.OPEN.name(), "Auto-opened upon agent assignment");
        }

        Ticket saved = ticketRepository.save(ticket);

        // Rule 5: Every assignment change creates a history record
        recordHistory(saved, currentUser, action, "assignedTo", previousAssignee, agent.getFullName(), request.note());

        return toResponse(saved);
    }

    @Transactional
    public TicketResponse changePriority(Long id, ChangePriorityRequest request, User currentUser) {
        Ticket ticket = findTicketOrThrow(id);
        ensureNotClosed(ticket); // Rule 8

        boolean isAssignedAgent = ticket.getAssignedTo() != null && ticket.getAssignedTo().getId().equals(currentUser.getId());
        if (!currentUser.hasRole("ADMIN") && !isManagerOfTicketDepartment(ticket, currentUser) && !isAssignedAgent) {
            throw new AccessDeniedException("Not authorized to change ticket priority");
        }

        TicketPriority oldPriority = ticket.getPriority();
        if (oldPriority != request.priority()) {
            ticket.setPriority(request.priority());
            ticket.setSlaDueAt(ticket.getCreatedAt().plus(getSlaDuration(request.priority())));
            recordHistory(ticket, currentUser, HistoryActionType.PRIORITY_CHANGED,
                    "priority", oldPriority.name(), request.priority().name(), request.note());
        }

        return toResponse(ticketRepository.save(ticket));
    }

    @Transactional
    public TicketResponse changeStatus(Long id, ChangeStatusRequest request, User currentUser) {
        Ticket ticket = findTicketOrThrow(id);

        // If manager, verify department scope
        if (currentUser.hasRole("MANAGER") && !currentUser.hasRole("ADMIN")
                && !isManagerOfTicketDepartment(ticket, currentUser)
                && !ticket.getCreatedBy().getId().equals(currentUser.getId())) {
            throw new AccessDeniedException("Managers can only change status of tickets in their own department");
        }

        // Validate workflow transition & role permissions (Step 4.3 + Rules 2, 7, 8)
        workflowValidator.validateTransition(ticket, request.status(), request.note(), currentUser);

        TicketStatus oldStatus = ticket.getStatus();
        TicketStatus newStatus = request.status();
        ticket.setStatus(newStatus);

        if (newStatus == TicketStatus.RESOLVED) {
            ticket.setResolvedAt(Instant.now());
            ticket.setResolutionNote(request.note().trim());
        } else if (newStatus == TicketStatus.CLOSED) {
            ticket.setClosedAt(Instant.now());
        } else if (newStatus == TicketStatus.REOPENED) {
            ticket.setResolvedAt(null);
        }

        Ticket saved = ticketRepository.save(ticket);

        // Rule 6: Every status change creates a history record
        HistoryActionType action = (newStatus == TicketStatus.REOPENED)
                ? HistoryActionType.REOPENED : HistoryActionType.STATUS_CHANGED;
        recordHistory(saved, currentUser, action, "status", oldStatus.name(), newStatus.name(), request.note());

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public Page<TicketResponse> getMyTickets(Pageable pageable, User currentUser) {
        Specification<Ticket> spec = (root, query, cb) ->
                cb.equal(root.get("createdBy").get("id"), currentUser.getId());
        return ticketRepository.findAll(spec, pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public Page<TicketResponse> getAssignedToMe(Pageable pageable, User currentUser) {
        Specification<Ticket> spec = (root, query, cb) ->
                cb.equal(root.get("assignedTo").get("id"), currentUser.getId());
        return ticketRepository.findAll(spec, pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public Page<TicketResponse> getDepartmentTickets(Pageable pageable, User currentUser) {
        User fullUser = userRepository.findById(currentUser.getId()).orElseThrow();
        if (fullUser.getDepartment() == null) {
            throw new IllegalStateException("Current user is not assigned to any department");
        }
        Long deptId = fullUser.getDepartment().getId();
        Specification<Ticket> spec = (root, query, cb) ->
                cb.equal(root.get("department").get("id"), deptId);
        return ticketRepository.findAll(spec, pageable).map(this::toResponse);
    }

    // --- Helper Methods ---

    private void verifyCanViewTicket(Ticket ticket, User currentUser) {
        if (currentUser.hasRole("ADMIN")) return;
        if (ticket.getCreatedBy().getId().equals(currentUser.getId())) return; // Rule 1
        if (currentUser.hasRole("AGENT") && ticket.getAssignedTo() != null
                && ticket.getAssignedTo().getId().equals(currentUser.getId())) return; // Rule 2
        if (currentUser.hasRole("MANAGER") && isManagerOfTicketDepartment(ticket, currentUser)) return; // Rule 3

        throw new AccessDeniedException("You do not have permission to view this ticket");
    }

    private boolean isManagerOfTicketDepartment(Ticket ticket, User currentUser) {
        if (!currentUser.hasRole("MANAGER") || ticket.getDepartment() == null) return false;
        Long managerDeptId = resolveManagerDepartmentId(currentUser);
        return managerDeptId != null && managerDeptId.equals(ticket.getDepartment().getId());
    }

    private Long resolveManagerDepartmentId(User currentUser) {
        if (!currentUser.hasRole("MANAGER") || currentUser.hasRole("ADMIN")) return null;
        return userRepository.findById(currentUser.getId())
                .map(u -> u.getDepartment() != null ? u.getDepartment().getId() : null)
                .orElse(null);
    }

    private void ensureNotClosed(Ticket ticket) {
        if (ticket.getStatus() == TicketStatus.CLOSED) {
            throw new IllegalStateException("Closed tickets cannot be modified");
        }
    }

    private Ticket findTicketOrThrow(Long id) {
        return ticketRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Ticket not found with id: " + id));
    }

    private void recordHistory(Ticket ticket, User actor, HistoryActionType action,
                               String field, String oldVal, String newVal, String note) {
        User managedActor = userRepository.getReferenceById(actor.getId());
        TicketHistory history = TicketHistory.builder()
                .ticket(ticket)
                .changedBy(managedActor)
                .actionType(action)
                .fieldName(field)
                .oldValue(oldVal)
                .newValue(newVal)
                .note(note)
                .build();
        historyRepository.save(history);
    }

    private String generateTicketNumber() {
        String datePart = LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE);
        String randomPart = UUID.randomUUID().toString().substring(0, 5).toUpperCase();
        return "TKT-" + datePart + "-" + randomPart;
    }

    private Instant calculateSlaDeadline(TicketPriority priority) {
        return Instant.now().plus(getSlaDuration(priority));
    }

    private Duration getSlaDuration(TicketPriority priority) {
        return switch (priority) {
            case CRITICAL -> Duration.ofHours(4);
            case HIGH -> Duration.ofHours(8);
            case MEDIUM -> Duration.ofHours(24);
            case LOW -> Duration.ofHours(72);
        };
    }

    private String computeSlaStatus(Ticket ticket) {
        if (ticket.getSlaDueAt() == null) return "N/A";
        if (ticket.getStatus() == TicketStatus.RESOLVED || ticket.getStatus() == TicketStatus.CLOSED) {
            Instant end = ticket.getResolvedAt() != null ? ticket.getResolvedAt() : Instant.now();
            return end.isAfter(ticket.getSlaDueAt()) ? "BREACHED" : "MET";
        }
        Instant now = Instant.now();
        if (now.isAfter(ticket.getSlaDueAt())) return "BREACHED";
        if (now.plus(Duration.ofHours(2)).isAfter(ticket.getSlaDueAt())) return "AT_RISK";
        return "ON_TRACK";
    }

    private TicketResponse toResponse(Ticket t) {
        return new TicketResponse(
                t.getId(),
                t.getTicketNumber(),
                t.getTitle(),
                t.getDescription(),
                t.getCategory().getId(),
                t.getCategory().getName(),
                t.getPriority(),
                t.getStatus(),
                t.getCreatedBy().getId(),
                t.getCreatedBy().getFullName(),
                t.getAssignedTo() != null ? t.getAssignedTo().getId() : null,
                t.getAssignedTo() != null ? t.getAssignedTo().getFullName() : null,
                t.getDepartment() != null ? t.getDepartment().getId() : null,
                t.getDepartment() != null ? t.getDepartment().getName() : null,
                t.getResolutionNote(),
                t.getSlaDueAt(),
                computeSlaStatus(t),
                t.getCreatedAt(),
                t.getUpdatedAt(),
                t.getResolvedAt(),
                t.getClosedAt()
        );
    }
}