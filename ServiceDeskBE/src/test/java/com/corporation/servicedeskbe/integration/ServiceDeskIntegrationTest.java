package com.corporation.servicedeskbe.integration;

import com.corporation.servicedeskbe.auth.dto.AuthResponse;
import com.corporation.servicedeskbe.auth.dto.LoginRequest;
import com.corporation.servicedeskbe.auth.dto.RefreshTokenRequest;
import com.corporation.servicedeskbe.auth.dto.RegisterRequest;
import com.corporation.servicedeskbe.common.enums.RoleName;
import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.notification.repository.NotificationRepository;
import com.corporation.servicedeskbe.role.entity.Role;
import com.corporation.servicedeskbe.role.repository.RoleRepository;
import com.corporation.servicedeskbe.sla.entity.TicketSla;
import com.corporation.servicedeskbe.sla.repository.TicketSlaRepository;
import com.corporation.servicedeskbe.ticket.dto.*;
import com.corporation.servicedeskbe.ticket.entity.TicketCategory;
import com.corporation.servicedeskbe.ticket.repository.TicketCategoryRepository;
import com.corporation.servicedeskbe.user.dto.CreateUserRequest;
import com.corporation.servicedeskbe.user.dto.UserDetailResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ServiceDeskIntegrationTest {

    @TempDir
    static Path tempUploadDir;

    @DynamicPropertySource
    static void registerDynamicProperties(DynamicPropertyRegistry registry) {
        registry.add("app.storage.upload-dir", () -> tempUploadDir.toAbsolutePath().toString());
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private RoleRepository roleRepository;
    @Autowired private DepartmentRepository departmentRepository;
    @Autowired private TicketCategoryRepository categoryRepository;
    @Autowired private TicketSlaRepository ticketSlaRepository;
    @Autowired private NotificationRepository notificationRepository;
    @Autowired private com.corporation.servicedeskbe.user.service.UserService userService;

    private Department itDept;
    private Department networkDept;
    private TicketCategory itCategory;
    private TicketCategory networkCategory;

    private String adminToken;
    private String itManagerToken;
    private String itAgentToken;
    private Long itAgentId;
    private String emp1Token;
    private Long emp1Id;
    private String emp2Token;

    @BeforeEach
    void setUpFixtures() throws Exception {
        itDept = departmentRepository.save(Department.builder()
                .name("Test IT Dept").description("IT Dept").build());
        networkDept = departmentRepository.save(Department.builder()
                .name("Test Network Dept").description("Net Dept").build());

        itCategory = categoryRepository.save(TicketCategory.builder()
                .name("Test IT Category").description("IT Cat").defaultDepartment(itDept).active(true).build());
        networkCategory = categoryRepository.save(TicketCategory.builder()
                .name("Test Net Category").description("Net Cat").defaultDepartment(networkDept).active(true).build());

        userService.createUser(new CreateUserRequest(
                "Sys Admin", "test.admin@corp.com", "AdminPass123!", itDept.getId(), Set.of(RoleName.ROLE_ADMIN)
        ), null);
        userService.createUser(new CreateUserRequest(
                "IT Manager", "test.manager@corp.com", "ManagerPass123!", itDept.getId(), Set.of(RoleName.ROLE_MANAGER)
        ), null);
        UserDetailResponse agentRes = userService.createUser(new CreateUserRequest(
                "IT Agent", "test.agent@corp.com", "AgentPass123!", itDept.getId(), Set.of(RoleName.ROLE_AGENT)
        ), null);
        itAgentId = agentRes.id();

        UserDetailResponse emp1Res = userService.createUser(new CreateUserRequest(
                "Employee One", "test.emp1@corp.com", "EmpPass123!", null, Set.of(RoleName.ROLE_EMPLOYEE)
        ), null);
        emp1Id = emp1Res.id();

        userService.createUser(new CreateUserRequest(
                "Employee Two", "test.emp2@corp.com", "EmpPass123!", null, Set.of(RoleName.ROLE_EMPLOYEE)
        ), null);

        adminToken = loginAndGetAccessToken("test.admin@corp.com", "AdminPass123!");
        itManagerToken = loginAndGetAccessToken("test.manager@corp.com", "ManagerPass123!");
        itAgentToken = loginAndGetAccessToken("test.agent@corp.com", "AgentPass123!");
        emp1Token = loginAndGetAccessToken("test.emp1@corp.com", "EmpPass123!");
        emp2Token = loginAndGetAccessToken("test.emp2@corp.com", "EmpPass123!");
    }

    @Test
    void authLifecycle_registerLoginRefreshRotationAndReuseDetection() throws Exception {
        // 1. Register new employee
        RegisterRequest reg = new RegisterRequest("Alice User", "alice.new@corp.com", "AlicePass123!", null);
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("alice.new@corp.com"))
                .andExpect(jsonPath("$.roles[0]").value("ROLE_EMPLOYEE"));

        // 2. Login
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("alice.new@corp.com", "AlicePass123!"))))
                .andExpect(status().isOk())
                .andReturn();
        AuthResponse tokens1 = objectMapper.readValue(loginResult.getResponse().getContentAsString(), AuthResponse.class);

        // 3. /api/auth/me works
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + tokens1.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("alice.new@corp.com"));

        // 4. Refresh rotates token
        MvcResult refreshResult = mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RefreshTokenRequest(tokens1.refreshToken()))))
                .andExpect(status().isOk())
                .andReturn();
        AuthResponse tokens2 = objectMapper.readValue(refreshResult.getResponse().getContentAsString(), AuthResponse.class);
        assertNotEquals(tokens1.refreshToken(), tokens2.refreshToken());

        // 5. Reusing old refresh token fails with 401 AND revokes rotated token!
        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RefreshTokenRequest(tokens1.refreshToken()))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RefreshTokenRequest(tokens2.refreshToken()))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void authorizationMatrix_enforcesRoleAndResourceOwnership() throws Exception {
        // Emp1 creates a ticket in IT Dept and Emp2 creates a ticket in Network Dept
        Long emp1TicketId = createTicketViaApi(emp1Token, "Wi-Fi broken", itCategory.getId(), TicketPriority.HIGH);
        Long emp2TicketId = createTicketViaApi(emp2Token, "Firewall rule", networkCategory.getId(), TicketPriority.MEDIUM);

        // EMPLOYEE: read own ticket -> 200
        mockMvc.perform(get("/api/tickets/" + emp1TicketId).header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isOk());

        // EMPLOYEE: read another employee's ticket -> 403
        mockMvc.perform(get("/api/tickets/" + emp2TicketId).header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isForbidden());

        // EMPLOYEE: list /api/tickets -> strictly sees only own ticket
        mockMvc.perform(get("/api/tickets").header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(emp1TicketId));

        // EMPLOYEE: assign ticket -> 403
        mockMvc.perform(patch("/api/tickets/" + emp1TicketId + "/assign")
                        .header("Authorization", "Bearer " + emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssignTicketRequest(itAgentId, null))))
                .andExpect(status().isForbidden());

        // AGENT: before assignment cannot read unassigned ticket -> 403
        mockMvc.perform(get("/api/tickets/" + emp1TicketId).header("Authorization", "Bearer " + itAgentToken))
                .andExpect(status().isForbidden());

        // AGENT: assign ticket -> 403
        mockMvc.perform(patch("/api/tickets/" + emp1TicketId + "/assign")
                        .header("Authorization", "Bearer " + itAgentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssignTicketRequest(itAgentId, null))))
                .andExpect(status().isForbidden());

        // MANAGER: assign ticket outside own department -> 403
        mockMvc.perform(patch("/api/tickets/" + emp2TicketId + "/assign")
                        .header("Authorization", "Bearer " + itManagerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssignTicketRequest(itAgentId, null))))
                .andExpect(status().isForbidden());

        // MANAGER: assign ticket in own department -> 200
        mockMvc.perform(patch("/api/tickets/" + emp1TicketId + "/assign")
                        .header("Authorization", "Bearer " + itManagerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssignTicketRequest(itAgentId, "Assigning to IT Agent"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.assignedToId").value(itAgentId));

        // AGENT: read assigned ticket -> 200, and /api/tickets list shows only assigned ticket (not emp2TicketId!)
        mockMvc.perform(get("/api/tickets/" + emp1TicketId).header("Authorization", "Bearer " + itAgentToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/tickets").header("Authorization", "Bearer " + itAgentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(emp1TicketId));

        // ADMIN: manage users & view audit logs -> 200
        mockMvc.perform(get("/api/users").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
    }

    @Test
    void fullTicketLifecycle_slaCommentsAttachmentsDashboardsAndReports() throws Exception {
        // 1. Employee creates ticket -> SLA record initialized
        Long ticketId = createTicketViaApi(emp1Token, "Cannot connect to VPN", itCategory.getId(), TicketPriority.CRITICAL);

        TicketSla sla = ticketSlaRepository.findByTicketId(ticketId).orElseThrow();
        assertNull(sla.getFirstRespondedAt());
        assertNull(sla.getResolvedAt());

        // 2. Manager assigns agent
        mockMvc.perform(patch("/api/tickets/" + ticketId + "/assign")
                        .header("Authorization", "Bearer " + itManagerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssignTicketRequest(itAgentId, "Urgent VPN"))))
                .andExpect(status().isOk());

        long empNotifBeforeInternal = notificationRepository.countByUserIdAndReadFalse(emp1Id);

        // 3. Agent adds INTERNAL note -> hidden from Employee and does NOT notify Employee
        mockMvc.perform(post("/api/tickets/" + ticketId + "/comments")
                        .header("Authorization", "Bearer " + itAgentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCommentRequest("Internal root cause check", true))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.internal").value(true));

        assertEquals(empNotifBeforeInternal, notificationRepository.countByUserIdAndReadFalse(emp1Id),
                "Internal notes must never trigger Employee notifications");

        // Employee tries to post internal=true -> server forces internal=false
        mockMvc.perform(post("/api/tickets/" + ticketId + "/comments")
                        .header("Authorization", "Bearer " + emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCommentRequest("My employee reply", true))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.internal").value(false));

        // Agent adds PUBLIC comment -> records SLA firstRespondedAt & notifies Employee
        mockMvc.perform(post("/api/tickets/" + ticketId + "/comments")
                        .header("Authorization", "Bearer " + itAgentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCommentRequest("Checking your VPN profile now", false))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.internal").value(false));

        assertNotNull(ticketSlaRepository.findByTicketId(ticketId).orElseThrow().getFirstRespondedAt());
        assertTrue(notificationRepository.countByUserIdAndReadFalse(emp1Id) > empNotifBeforeInternal);

        // Employee fetches comments -> sees 2 public comments, NEVER the internal note!
        mockMvc.perform(get("/api/tickets/" + ticketId + "/comments")
                        .header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));

        // Agent fetches comments -> sees all 3 comments
        mockMvc.perform(get("/api/tickets/" + ticketId + "/comments")
                        .header("Authorization", "Bearer " + itAgentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3));

        // 4. Attachment upload & authorization check
        MockMultipartFile logFile = new MockMultipartFile(
                "file", "vpn-debug.log", "text/plain", "VPN connection timeout".getBytes(StandardCharsets.UTF_8)
        );
        MvcResult uploadRes = mockMvc.perform(multipart("/api/tickets/" + ticketId + "/attachments")
                        .file(logFile)
                        .header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode attachmentJson = objectMapper.readTree(uploadRes.getResponse().getContentAsString());
        long attachmentId = attachmentJson.get("id").asLong();

        // Authorized agent can download via /api/attachments/{id}; unrelated emp2 gets 403!
        mockMvc.perform(get("/api/attachments/" + attachmentId)
                        .header("Authorization", "Bearer " + itAgentToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/attachments/" + attachmentId)
                        .header("Authorization", "Bearer " + emp2Token))
                .andExpect(status().isForbidden());

        // 5. Workflow transitions: OPEN -> IN_PROGRESS -> RESOLVED -> REOPENED -> IN_PROGRESS -> RESOLVED -> CLOSED
        mockMvc.perform(patch("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + itAgentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangeStatusRequest(TicketStatus.IN_PROGRESS, null))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));

        mockMvc.perform(patch("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + itAgentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangeStatusRequest(TicketStatus.RESOLVED, "Reset VPN certificate"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"));

        assertNotNull(ticketSlaRepository.findByTicketId(ticketId).orElseThrow().getResolvedAt());

        // Employee reopens via POST /api/tickets/{id}/reopen
        mockMvc.perform(post("/api/tickets/" + ticketId + "/reopen")
                        .header("Authorization", "Bearer " + emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Still failing on mobile"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REOPENED"));

        assertNull(ticketSlaRepository.findByTicketId(ticketId).orElseThrow().getResolvedAt());

        // Agent resumes and resolves again, Employee closes via POST /api/tickets/{id}/close
        mockMvc.perform(patch("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + itAgentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangeStatusRequest(TicketStatus.IN_PROGRESS, null))))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + itAgentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangeStatusRequest(TicketStatus.RESOLVED, "Updated mobile profile"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/tickets/" + ticketId + "/close")
                        .header("Authorization", "Bearer " + emp1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("note", "Confirmed working!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));

        // Closed ticket rejects further status change with 409 Conflict
        mockMvc.perform(patch("/api/tickets/" + ticketId + "/status")
                        .header("Authorization", "Bearer " + itManagerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangeStatusRequest(TicketStatus.IN_PROGRESS, null))))
                .andExpect(status().isConflict());

        // 6. Ticket history, keyword search, categories, SLA policies, dashboards, reports, and 400 enum mismatch
        mockMvc.perform(get("/api/tickets/" + ticketId + "/history")
                        .header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").isNumber());

        mockMvc.perform(get("/api/tickets").param("keyword", "vpn")
                        .header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1));

        mockMvc.perform(get("/api/tickets").param("status", "NOT_A_REAL_STATUS")
                        .header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/categories").header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/sla/policies").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/dashboard/admin").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/dashboard/manager").header("Authorization", "Bearer " + itManagerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.departmentId").value(itDept.getId()));
        mockMvc.perform(get("/api/dashboard/agent").header("Authorization", "Bearer " + itAgentToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/dashboard/employee").header("Authorization", "Bearer " + emp1Token))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/reports/tickets-by-status").header("Authorization", "Bearer " + itManagerToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/reports/agent-performance").header("Authorization", "Bearer " + itManagerToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/reports/sla-compliance").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }

    private String loginAndGetAccessToken(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readValue(result.getResponse().getContentAsString(), AuthResponse.class).accessToken();
    }

    private Long createTicketViaApi(String bearerToken, String title, Long categoryId, TicketPriority priority) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + bearerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new CreateTicketRequest(title, "Detailed description for " + title, categoryId, priority))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }
}
