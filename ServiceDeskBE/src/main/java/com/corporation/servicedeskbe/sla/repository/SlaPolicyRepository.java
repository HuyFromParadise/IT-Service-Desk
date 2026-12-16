package com.corporation.servicedeskbe.sla.repository;

import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.sla.entity.SlaPolicy;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface SlaPolicyRepository extends JpaRepository<SlaPolicy, Long> {
    Optional<SlaPolicy> findByPriorityAndActiveTrue(TicketPriority priority);
    Optional<SlaPolicy> findByPriority(TicketPriority priority);
}