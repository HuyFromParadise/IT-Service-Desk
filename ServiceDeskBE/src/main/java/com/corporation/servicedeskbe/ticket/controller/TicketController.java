package com.corporation.servicedeskbe.ticket.controller;

import com.corporation.servicedeskbe.common.enums.SlaStatusFilter;
import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.ticket.dto.*;
import com.corporation.servicedeskbe.ticket.service.TicketService;
import com.corporation.servicedeskbe.user.entity.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/tickets")
@RequiredArgsConstructor
public class TicketController {

    private final TicketService ticketService;

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "ticketNumber", "title", "priority", "status", "createdAt", "updatedAt", "slaDueAt"
    );

    @PostMapping
    public ResponseEntity<TicketResponse> createTicket(@Valid @RequestBody CreateTicketRequest request,
                                                       @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ticketService.createTicket(request, currentUser));
    }

    @GetMapping
    public ResponseEntity<Page<TicketResponse>> searchTickets(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String ticketNumber,
            @RequestParam(required = false) TicketStatus status,
            @RequestParam(required = false) TicketPriority priority,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Long assignedToId,
            @RequestParam(required = false) Long departmentId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant createdFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant createdTo,
            @RequestParam(required = false) SlaStatusFilter slaStatus,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "DESC") Sort.Direction direction,
            @AuthenticationPrincipal User currentUser) {

        TicketFilterRequest filter = new TicketFilterRequest(
                keyword, ticketNumber, status, priority, categoryId, assignedToId,
                departmentId, createdFrom, createdTo, slaStatus
        );
        Pageable pageable = buildPageable(page, size, sortBy, direction);
        return ResponseEntity.ok(ticketService.searchTickets(filter, pageable, currentUser));
    }

    @GetMapping("/{id}")
    public ResponseEntity<TicketResponse> getTicketById(@PathVariable Long id,
                                                        @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.getTicketById(id, currentUser));
    }

    @GetMapping("/{id}/history")
    public ResponseEntity<List<TicketHistoryResponse>> getTicketHistory(@PathVariable Long id,
                                                                        @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.getTicketHistory(id, currentUser));
    }

    @PutMapping("/{id}")
    public ResponseEntity<TicketResponse> updateTicket(@PathVariable Long id,
                                                       @Valid @RequestBody UpdateTicketRequest request,
                                                       @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.updateTicket(id, request, currentUser));
    }

    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @PatchMapping("/{id}/assign")
    public ResponseEntity<TicketResponse> assignAgent(@PathVariable Long id,
                                                      @Valid @RequestBody AssignTicketRequest request,
                                                      @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.assignAgent(id, request, currentUser));
    }

    @PreAuthorize("hasAnyRole('AGENT', 'MANAGER', 'ADMIN')")
    @PatchMapping("/{id}/priority")
    public ResponseEntity<TicketResponse> changePriority(@PathVariable Long id,
                                                         @Valid @RequestBody ChangePriorityRequest request,
                                                         @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.changePriority(id, request, currentUser));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<TicketResponse> changeStatus(@PathVariable Long id,
                                                       @Valid @RequestBody ChangeStatusRequest request,
                                                       @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.changeStatus(id, request, currentUser));
    }

    @PostMapping("/{id}/close")
    public ResponseEntity<TicketResponse> closeTicket(@PathVariable Long id,
                                                      @RequestBody(required = false) Map<String, String> body,
                                                      @AuthenticationPrincipal User currentUser) {
        String note = body != null ? body.get("note") : null;
        return ResponseEntity.ok(ticketService.changeStatus(id, new ChangeStatusRequest(TicketStatus.CLOSED, note), currentUser));
    }

    @PostMapping("/{id}/reopen")
    public ResponseEntity<TicketResponse> reopenTicket(@PathVariable Long id,
                                                       @RequestBody(required = false) Map<String, String> body,
                                                       @AuthenticationPrincipal User currentUser) {
        String note = body != null ? body.getOrDefault("note", body.get("reason")) : null;
        return ResponseEntity.ok(ticketService.changeStatus(id, new ChangeStatusRequest(TicketStatus.REOPENED, note), currentUser));
    }

    @GetMapping({"/my-tickets", "/my"})
    public ResponseEntity<Page<TicketResponse>> getMyTickets(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "DESC") Sort.Direction direction,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.getMyTickets(buildPageable(page, size, sortBy, direction), currentUser));
    }

    @PreAuthorize("hasAnyRole('AGENT', 'MANAGER', 'ADMIN')")
    @GetMapping({"/assigned-to-me", "/assigned"})
    public ResponseEntity<Page<TicketResponse>> getAssignedToMe(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "DESC") Sort.Direction direction,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.getAssignedToMe(buildPageable(page, size, sortBy, direction), currentUser));
    }

    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @GetMapping("/department")
    public ResponseEntity<Page<TicketResponse>> getDepartmentTickets(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "DESC") Sort.Direction direction,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(ticketService.getDepartmentTickets(buildPageable(page, size, sortBy, direction), currentUser));
    }

    private Pageable buildPageable(int page, int size, String sortBy, Sort.Direction direction) {
        String safeSort = ALLOWED_SORT_FIELDS.contains(sortBy) ? sortBy : "createdAt";
        int safeSize = Math.min(Math.max(size, 1), 100);
        return PageRequest.of(Math.max(page, 0), safeSize, Sort.by(direction, safeSort));
    }
}
