package com.corporation.servicedeskbe.ticket.repository;

import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.dashboard.dto.AgentPerformanceDto;
import com.corporation.servicedeskbe.dashboard.dto.AgentWorkloadDto;
import com.corporation.servicedeskbe.dashboard.dto.PriorityCountDto;
import com.corporation.servicedeskbe.dashboard.dto.StatusCountDto;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface TicketRepository extends JpaRepository<Ticket, Long>, JpaSpecificationExecutor<Ticket> {

    @Override
    @EntityGraph(attributePaths = {"category", "createdBy", "assignedTo", "department"})
    Page<Ticket> findAll(@Nullable Specification<Ticket> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"category", "createdBy", "assignedTo", "department"})
    Optional<Ticket> findWithDetailsById(Long id);

    Optional<Ticket> findByTicketNumber(String ticketNumber);

    boolean existsByDepartmentId(Long departmentId);

    @Query("""
        SELECT t FROM Ticket t
        LEFT JOIN FETCH t.assignedTo
        WHERE t.status IN :unresolvedStatuses
        AND t.slaDueAt IS NOT NULL
        AND t.slaDueAt > :now
        AND t.slaDueAt <= :warningThreshold
    """)
    List<Ticket> findAtRiskUnresolvedTickets(@Param("unresolvedStatuses") Collection<TicketStatus> unresolvedStatuses,
                                             @Param("now") Instant now,
                                             @Param("warningThreshold") Instant warningThreshold);

    // --- ADMIN & REPORT AGGREGATIONS ---
    @Query("""
        SELECT new com.corporation.servicedeskbe.dashboard.dto.PriorityCountDto(t.priority, COUNT(t))
        FROM Ticket t GROUP BY t.priority
    """)
    List<PriorityCountDto> countTicketsByPriority();

    @Query("""
        SELECT new com.corporation.servicedeskbe.dashboard.dto.StatusCountDto(t.status, COUNT(t))
        FROM Ticket t GROUP BY t.status
    """)
    List<StatusCountDto> countTicketsByStatus();

    @Query("""
        SELECT new com.corporation.servicedeskbe.dashboard.dto.StatusCountDto(t.status, COUNT(t))
        FROM Ticket t WHERE t.department.id = :deptId GROUP BY t.status
    """)
    List<StatusCountDto> countTicketsByStatusForDepartment(@Param("deptId") Long deptId);

    long countByDepartmentId(Long departmentId);

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.department.id = :deptId " +
            "AND t.status IN ('NEW', 'OPEN', 'IN_PROGRESS', 'WAITING_FOR_EMPLOYEE', 'REOPENED')")
    long countOpenTicketsByDepartmentId(@Param("deptId") Long deptId);

    long countByDepartmentIdAndAssignedToIsNull(Long departmentId);

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.department.id = :deptId " +
            "AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED') " +
            "AND t.slaDueAt IS NOT NULL AND t.slaDueAt < :now")
    long countOverdueTicketsByDepartmentId(@Param("deptId") Long deptId, @Param("now") Instant now);

    @Query("""
        SELECT new com.corporation.servicedeskbe.dashboard.dto.AgentWorkloadDto(
            u.id,
            u.fullName,
            u.email,
            COUNT(t.id),
            COALESCE(SUM(CASE WHEN t.status = 'IN_PROGRESS' THEN 1L ELSE 0L END), 0L),
            COALESCE(SUM(CASE WHEN t.slaDueAt IS NOT NULL AND t.slaDueAt < :now THEN 1L ELSE 0L END), 0L)
        )
        FROM User u
        JOIN u.roles r
        LEFT JOIN Ticket t ON t.assignedTo.id = u.id
            AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED')
        WHERE u.department.id = :deptId
          AND r.name = 'ROLE_AGENT'
          AND u.status = 'ACTIVE'
        GROUP BY u.id, u.fullName, u.email
        ORDER BY COUNT(t.id) ASC
    """)
    List<AgentWorkloadDto> findAgentWorkloadByDepartment(@Param("deptId") Long deptId, @Param("now") Instant now);

    @Query("""
        SELECT new com.corporation.servicedeskbe.dashboard.dto.AgentPerformanceDto(
            u.id,
            u.fullName,
            u.email,
            COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED') THEN 1L ELSE 0L END), 0L),
            COALESCE(SUM(CASE WHEN t.status IN ('RESOLVED', 'CLOSED') THEN 1L ELSE 0L END), 0L),
            COALESCE(SUM(CASE WHEN t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED') AND t.slaDueAt IS NOT NULL AND t.slaDueAt < :now THEN 1L ELSE 0L END), 0L)
        )
        FROM User u
        JOIN u.roles r
        LEFT JOIN Ticket t ON t.assignedTo.id = u.id
        WHERE (:deptId IS NULL OR u.department.id = :deptId)
          AND r.name = 'ROLE_AGENT'
        GROUP BY u.id, u.fullName, u.email
        ORDER BY u.fullName ASC
    """)
    List<AgentPerformanceDto> findAgentPerformanceReport(@Param("deptId") Long deptId, @Param("now") Instant now);

    // --- AGENT AGGREGATIONS ---
    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.assignedTo.id = :agentId " +
            "AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED')")
    long countActiveAssignedTickets(@Param("agentId") Long agentId);

    long countByAssignedToIdAndStatus(Long agentId, TicketStatus status);

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.assignedTo.id = :agentId " +
            "AND t.status IN ('RESOLVED', 'CLOSED')")
    long countResolvedOrClosedByAgent(@Param("agentId") Long agentId);

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.assignedTo.id = :agentId " +
            "AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED') " +
            "AND t.slaDueAt IS NOT NULL AND t.slaDueAt < :now")
    long countOverdueAssignedTickets(@Param("agentId") Long agentId, @Param("now") Instant now);

    // --- EMPLOYEE AGGREGATIONS ---
    long countByCreatedById(Long createdById);

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.createdBy.id = :userId " +
            "AND t.status IN ('NEW', 'OPEN', 'IN_PROGRESS', 'WAITING_FOR_EMPLOYEE', 'REOPENED')")
    long countOpenTicketsByCreator(@Param("userId") Long userId);

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.createdBy.id = :userId " +
            "AND t.status IN ('RESOLVED', 'CLOSED')")
    long countResolvedOrClosedByCreator(@Param("userId") Long userId);
}
