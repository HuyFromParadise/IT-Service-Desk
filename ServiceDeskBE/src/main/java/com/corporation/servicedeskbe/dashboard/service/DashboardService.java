package com.corporation.servicedeskbe.dashboard.service;

import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.dashboard.dto.*;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.sla.repository.TicketSlaRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketHistoryRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class DashboardService {

    private final UserRepository userRepository;
    private final DepartmentRepository departmentRepository;
    private final TicketRepository ticketRepository;
    private final TicketSlaRepository ticketSlaRepository;
    private final TicketHistoryRepository ticketHistoryRepository;
    private final CacheManager cacheManager;

    @Cacheable(value = "adminDashboard", key = "'summary'")
    @Transactional(readOnly = true)
    public AdminDashboardResponse getAdminDashboard() {
        Instant now = Instant.now();

        long totalUsers = userRepository.count();
        long totalDepartments = departmentRepository.count();
        long totalTickets = ticketRepository.count();
        List<PriorityCountDto> byPriority = ticketRepository.countTicketsByPriority();

        SlaComplianceDto slaCompliance = buildSlaComplianceDto(ticketSlaRepository.computeSlaCompliance(now));

        return new AdminDashboardResponse(
                totalUsers,
                totalDepartments,
                totalTickets,
                byPriority,
                slaCompliance
        );
    }

    @Transactional(readOnly = true)
    public ManagerDashboardResponse getManagerDashboard(User currentUser, Long requestedDepartmentId) {
        Department targetDept = resolveAuthorizedDepartment(currentUser, requestedDepartmentId);
        Long targetDeptId = targetDept.getId();

        // Try reading from Redis cache safely using resolved non-null departmentId
        try {
            Cache cache = cacheManager != null ? cacheManager.getCache("managerDashboard") : null;
            if (cache != null) {
                ManagerDashboardResponse cached = cache.get(targetDeptId, ManagerDashboardResponse.class);
                if (cached != null) {
                    return cached;
                }
            }
        } catch (RuntimeException ignored) {
            // Fall back to DB when Redis is offline
        }

        Instant now = Instant.now();
        ManagerDashboardResponse response = new ManagerDashboardResponse(
                targetDeptId,
                targetDept.getName(),
                ticketRepository.countByDepartmentId(targetDeptId),
                ticketRepository.countOpenTicketsByDepartmentId(targetDeptId),
                ticketRepository.countByDepartmentIdAndAssignedToIsNull(targetDeptId),
                ticketRepository.countOverdueTicketsByDepartmentId(targetDeptId, now),
                ticketRepository.findAgentWorkloadByDepartment(targetDeptId, now)
        );

        try {
            Cache cache = cacheManager != null ? cacheManager.getCache("managerDashboard") : null;
            if (cache != null) {
                cache.put(targetDeptId, response);
            }
        } catch (RuntimeException ignored) {
        }

        return response;
    }

    @Transactional(readOnly = true)
    public AgentDashboardResponse getAgentDashboard(User currentUser) {
        Long agentId = currentUser.getId();
        Instant now = Instant.now();

        return new AgentDashboardResponse(
                ticketRepository.countActiveAssignedTickets(agentId),
                ticketRepository.countByAssignedToIdAndStatus(agentId, TicketStatus.IN_PROGRESS),
                ticketRepository.countResolvedOrClosedByAgent(agentId),
                ticketRepository.countOverdueAssignedTickets(agentId, now)
        );
    }

    @Transactional(readOnly = true)
    public EmployeeDashboardResponse getEmployeeDashboard(User currentUser) {
        Long employeeId = currentUser.getId();

        return new EmployeeDashboardResponse(
                ticketRepository.countByCreatedById(employeeId),
                ticketRepository.countOpenTicketsByCreator(employeeId),
                ticketRepository.countResolvedOrClosedByCreator(employeeId),
                ticketHistoryRepository.findRecentActivityForEmployee(employeeId, PageRequest.of(0, 10))
        );
    }

    // --- Reports (Req 3.7 & 10) ---

    @Transactional(readOnly = true)
    public List<StatusCountDto> getTicketsByStatusReport(User currentUser, Long departmentId) {
        Long scopedDeptId = resolveOptionalReportDepartmentScope(currentUser, departmentId);
        return scopedDeptId == null
                ? ticketRepository.countTicketsByStatus()
                : ticketRepository.countTicketsByStatusForDepartment(scopedDeptId);
    }

    @Transactional(readOnly = true)
    public List<AgentPerformanceDto> getAgentPerformanceReport(User currentUser, Long departmentId) {
        Long scopedDeptId = resolveOptionalReportDepartmentScope(currentUser, departmentId);
        return ticketRepository.findAgentPerformanceReport(scopedDeptId, Instant.now());
    }

    @Transactional(readOnly = true)
    public SlaComplianceDto getSlaComplianceReport(User currentUser, Long departmentId) {
        Long scopedDeptId = resolveOptionalReportDepartmentScope(currentUser, departmentId);
        Instant now = Instant.now();
        TicketSlaRepository.SlaComplianceProjection proj = scopedDeptId == null
                ? ticketSlaRepository.computeSlaCompliance(now)
                : ticketSlaRepository.computeSlaComplianceByDepartment(scopedDeptId, now);
        return buildSlaComplianceDto(proj);
    }

    private Department resolveAuthorizedDepartment(User currentUser, Long requestedDepartmentId) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (currentUser.hasRole("ADMIN") && requestedDepartmentId != null) {
            return departmentRepository.findById(requestedDepartmentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + requestedDepartmentId));
        }

        if (user.getDepartment() == null) {
            throw new IllegalStateException("Manager is not assigned to any department");
        }
        if (requestedDepartmentId != null && !requestedDepartmentId.equals(user.getDepartment().getId())) {
            throw new AccessDeniedException("Managers can only view dashboard metrics for their own department");
        }
        return user.getDepartment();
    }

    private Long resolveOptionalReportDepartmentScope(User currentUser, Long requestedDepartmentId) {
        if (currentUser.hasRole("ADMIN")) {
            if (requestedDepartmentId != null && !departmentRepository.existsById(requestedDepartmentId)) {
                throw new ResourceNotFoundException("Department not found: " + requestedDepartmentId);
            }
            return requestedDepartmentId;
        }
        return resolveAuthorizedDepartment(currentUser, requestedDepartmentId).getId();
    }

    private SlaComplianceDto buildSlaComplianceDto(TicketSlaRepository.SlaComplianceProjection sla) {
        if (sla == null) {
            return new SlaComplianceDto(0, 0, 0, 100.0, 0, 0, 100.0);
        }
        long respEvaluated = sla.getResponseMet() + sla.getResponseBreached();
        long resEvaluated = sla.getResolutionMet() + sla.getResolutionBreached();

        double respRate = respEvaluated > 0
                ? Math.round((sla.getResponseMet() * 10000.0) / respEvaluated) / 100.0
                : 100.0;
        double resRate = resEvaluated > 0
                ? Math.round((sla.getResolutionMet() * 10000.0) / resEvaluated) / 100.0
                : 100.0;

        return new SlaComplianceDto(
                sla.getTotalTracked(),
                sla.getResponseMet(),
                sla.getResponseBreached(),
                respRate,
                sla.getResolutionMet(),
                sla.getResolutionBreached(),
                resRate
        );
    }
}
