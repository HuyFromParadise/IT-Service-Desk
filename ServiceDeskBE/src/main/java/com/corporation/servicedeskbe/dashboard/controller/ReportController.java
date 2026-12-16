package com.corporation.servicedeskbe.dashboard.controller;

import com.corporation.servicedeskbe.dashboard.dto.AgentPerformanceDto;
import com.corporation.servicedeskbe.dashboard.dto.SlaComplianceDto;
import com.corporation.servicedeskbe.dashboard.dto.StatusCountDto;
import com.corporation.servicedeskbe.dashboard.service.DashboardService;
import com.corporation.servicedeskbe.user.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/reports")
@PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
@RequiredArgsConstructor
public class ReportController {

    private final DashboardService dashboardService;

    @GetMapping("/tickets-by-status")
    public ResponseEntity<List<StatusCountDto>> getTicketsByStatus(
            @RequestParam(required = false) Long departmentId,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(dashboardService.getTicketsByStatusReport(currentUser, departmentId));
    }

    @GetMapping("/agent-performance")
    public ResponseEntity<List<AgentPerformanceDto>> getAgentPerformance(
            @RequestParam(required = false) Long departmentId,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(dashboardService.getAgentPerformanceReport(currentUser, departmentId));
    }

    @GetMapping("/sla-compliance")
    public ResponseEntity<SlaComplianceDto> getSlaCompliance(
            @RequestParam(required = false) Long departmentId,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(dashboardService.getSlaComplianceReport(currentUser, departmentId));
    }
}
