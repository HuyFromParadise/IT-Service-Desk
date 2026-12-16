package com.corporation.servicedeskbe.ticket.utils;

import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.ticket.dto.TicketFilterRequest;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.user.entity.User;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

public class TicketSpecification {

    public static Specification<Ticket> withFiltersAndRoleScope(TicketFilterRequest filter,
                                                                User currentUser,
                                                                Long managerDepartmentId) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            // 1. Fail-closed role-based data isolation (Req 2.1 & 7.3)
            if (currentUser.hasRole("ADMIN")) {
                // System-wide visibility
            } else if (currentUser.hasRole("MANAGER")) {
                if (managerDepartmentId != null) {
                    predicates.add(cb.or(
                            cb.equal(root.get("department").get("id"), managerDepartmentId),
                            cb.equal(root.get("createdBy").get("id"), currentUser.getId())
                    ));
                } else {
                    predicates.add(cb.equal(root.get("createdBy").get("id"), currentUser.getId()));
                }
            } else if (currentUser.hasRole("AGENT")) {
                predicates.add(cb.or(
                        cb.equal(root.get("assignedTo").get("id"), currentUser.getId()),
                        cb.equal(root.get("createdBy").get("id"), currentUser.getId())
                ));
            } else {
                // EMPLOYEE / USER / any other non-privileged role: strictly own created tickets
                predicates.add(cb.equal(root.get("createdBy").get("id"), currentUser.getId()));
            }

            if (filter == null) {
                return cb.and(predicates.toArray(new Predicate[0]));
            }

            // 2. Dynamic query filters (Req 3.9)
            if (filter.keyword() != null && !filter.keyword().isBlank()) {
                String pattern = "%" + filter.keyword().trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("ticketNumber")), pattern),
                        cb.like(cb.lower(root.get("title")), pattern)
                ));
            }
            if (filter.ticketNumber() != null && !filter.ticketNumber().isBlank()) {
                predicates.add(cb.like(cb.lower(root.get("ticketNumber")),
                        "%" + filter.ticketNumber().trim().toLowerCase() + "%"));
            }
            if (filter.status() != null) {
                predicates.add(cb.equal(root.get("status"), filter.status()));
            }
            if (filter.priority() != null) {
                predicates.add(cb.equal(root.get("priority"), filter.priority()));
            }
            if (filter.categoryId() != null) {
                predicates.add(cb.equal(root.get("category").get("id"), filter.categoryId()));
            }
            if (filter.assignedToId() != null) {
                predicates.add(cb.equal(root.get("assignedTo").get("id"), filter.assignedToId()));
            }
            if (filter.departmentId() != null) {
                predicates.add(cb.equal(root.get("department").get("id"), filter.departmentId()));
            }
            if (filter.createdFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), filter.createdFrom()));
            }
            if (filter.createdTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), filter.createdTo()));
            }
            if (filter.slaStatus() != null) {
                Instant now = Instant.now();
                Predicate unresolved = root.get("status").in(
                        TicketStatus.NEW, TicketStatus.OPEN,
                        TicketStatus.IN_PROGRESS, TicketStatus.WAITING_FOR_EMPLOYEE, TicketStatus.REOPENED
                );
                predicates.add(cb.isNotNull(root.get("slaDueAt")));
                predicates.add(unresolved);

                switch (filter.slaStatus()) {
                    case BREACHED -> predicates.add(cb.lessThan(root.get("slaDueAt"), now));
                    case AT_RISK -> predicates.add(cb.between(root.get("slaDueAt"), now, now.plus(Duration.ofHours(2))));
                    case ON_TRACK -> predicates.add(cb.greaterThan(root.get("slaDueAt"), now.plus(Duration.ofHours(2))));
                }
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
