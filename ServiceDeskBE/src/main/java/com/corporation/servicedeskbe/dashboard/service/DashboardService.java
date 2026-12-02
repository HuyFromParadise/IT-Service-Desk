package com.corporation.servicedeskbe.dashboard.service;

import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.dashboard.dto.*;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.sla.repository.TicketSlaRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketHistoryRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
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

    @Cacheable(value = "adminDashboard", key = "'summary'")
    @Transactional(readOnly = true)
    public AdminDashboardResponse getAdminDashboard() {
        Instant now = Instant.now();

        long totalUsers = userRepository.count();
        long totalDepartments = departmentRepository.count();
        long totalTickets = ticketRepository.count();
        List<PriorityCountDto> byPriority = ticketRepository.countTicketsByPriority();

        TicketSlaRepository.SlaComplianceProjection sla = ticketSlaRepository.computeSlaCompliance(now);
        long respEvaluated = sla.getResponseMet() + sla.getResponseBreached();
        long resEvaluated = sla.getResolutionMet() + sla.getResolutionBreached();

        double respRate = respEvaluated > 0
                ? Math.round((sla.getResponseMet() * 10000.0) / respEvaluated) / 100.0
                : 100.0;
        double resRate = resEvaluated > 0
                ? Math.round((sla.getResolutionMet() * 10000.0) / resEvaluated) / 100.0
                : 100.0;

        SlaComplianceDto slaCompliance = new SlaComplianceDto(
                sla.getTotalTracked(),
                sla.getResponseMet(),
                sla.getResponseBreached(),
                respRate,
                sla.getResolutionMet(),
                sla.getResolutionBreached(),
                resRate
        );

        return new AdminDashboardResponse(
                totalUsers,
                totalDepartments,
                totalTickets,
                byPriority,
                slaCompliance
        );
    }

    @CacheEvict(value = "managerDashboard", key = "#requestedDepartmentId")
    @Transactional(readOnly = true)
    public ManagerDashboardResponse getManagerDashboard(User currentUser, Long requestedDepartmentId) {
        User manager = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        Long targetDeptId;
        String targetDeptName;

        // ADMIN can optionally query any departmentId; MANAGER is strictly scoped to their own department
        if (currentUser.hasRole("ADMIN") && requestedDepartmentId != null) {
            Department dept = departmentRepository.findById(requestedDepartmentId)
                    .orElseThrow(() -> new IllegalArgumentException("Department not found: " + requestedDepartmentId));
            targetDeptId = dept.getId();
            targetDeptName = dept.getName();
        } else {
            if (manager.getDepartment() == null) {
                throw new IllegalStateException("Manager is not assigned to any department");
            }
            if (requestedDepartmentId != null && !requestedDepartmentId.equals(manager.getDepartment().getId())) {
                throw new AccessDeniedException("Managers can only view dashboard metrics for their own department");
            }
            targetDeptId = manager.getDepartment().getId();
            targetDeptName = manager.getDepartment().getName();
        }

        Instant now = Instant.now();
        return new ManagerDashboardResponse(
                targetDeptId,
                targetDeptName,
                ticketRepository.countByDepartmentId(targetDeptId),
                ticketRepository.countOpenTicketsByDepartmentId(targetDeptId),
                ticketRepository.countByDepartmentIdAndAssignedToIsNull(targetDeptId),
                ticketRepository.countOverdueTicketsByDepartmentId(targetDeptId, now),
                ticketRepository.findAgentWorkloadByDepartment(targetDeptId, now)
        );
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
}