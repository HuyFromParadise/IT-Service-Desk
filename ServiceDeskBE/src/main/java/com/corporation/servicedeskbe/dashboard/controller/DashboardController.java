package com.corporation.servicedeskbe.dashboard.controller;

import com.corporation.servicedeskbe.dashboard.dto.AdminDashboardResponse;
import com.corporation.servicedeskbe.dashboard.dto.AgentDashboardResponse;
import com.corporation.servicedeskbe.dashboard.dto.EmployeeDashboardResponse;
import com.corporation.servicedeskbe.dashboard.dto.ManagerDashboardResponse;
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

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService dashboardService;

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/admin")
    public ResponseEntity<AdminDashboardResponse> getAdminDashboard() {
        return ResponseEntity.ok(dashboardService.getAdminDashboard());
    }

    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @GetMapping("/manager")
    public ResponseEntity<ManagerDashboardResponse> getManagerDashboard(
            @RequestParam(required = false) Long departmentId,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(dashboardService.getManagerDashboard(currentUser, departmentId));
    }

    @PreAuthorize("hasAnyRole('AGENT', 'MANAGER', 'ADMIN')")
    @GetMapping("/agent")
    public ResponseEntity<AgentDashboardResponse> getAgentDashboard(
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(dashboardService.getAgentDashboard(currentUser));
    }

    @GetMapping("/employee")
    public ResponseEntity<EmployeeDashboardResponse> getEmployeeDashboard(
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(dashboardService.getEmployeeDashboard(currentUser));
    }
}