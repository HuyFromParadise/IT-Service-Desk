package com.corporation.servicedeskbe.ticket;

import com.corporation.servicedeskbe.audit.service.AuditLogService;
import com.corporation.servicedeskbe.common.enums.RoleName;
import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.common.enums.TicketStatus;
import com.corporation.servicedeskbe.common.enums.UserStatus;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.notification.service.NotificationService;
import com.corporation.servicedeskbe.role.entity.Role;
import com.corporation.servicedeskbe.sla.service.SlaService;
import com.corporation.servicedeskbe.ticket.dto.AssignTicketRequest;
import com.corporation.servicedeskbe.ticket.dto.TicketResponse;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.ticket.entity.TicketCategory;
import com.corporation.servicedeskbe.ticket.repository.TicketCategoryRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketHistoryRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import com.corporation.servicedeskbe.ticket.service.TicketService;
import com.corporation.servicedeskbe.ticket.utils.TicketWorkflowValidator;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TicketWorkflowAndAssignmentTest {

    @Mock private TicketRepository ticketRepository;
    @Mock private TicketCategoryRepository categoryRepository;
    @Mock private TicketHistoryRepository historyRepository;
    @Mock private UserRepository userRepository;
    @Mock private SlaService slaService;
    @Mock private NotificationService notificationService;
    @Mock private AuditLogService auditLogService;

    private final TicketWorkflowValidator validator = new TicketWorkflowValidator();
    private TicketService ticketService;

    private Department itDept;
    private Department networkDept;
    private User employee;
    private User manager;
    private User activeAgent;

    @BeforeEach
    void setUp() {
        ticketService = new TicketService(
                ticketRepository, categoryRepository, historyRepository,
                userRepository, validator, slaService, notificationService, auditLogService
        );
        itDept = Department.builder().id(1L).name("IT Support").build();
        networkDept = Department.builder().id(2L).name("Network").build();

        employee = User.builder()
                .id(10L).fullName("Emp").email("emp@corp.com").status(UserStatus.ACTIVE)
                .roles(Set.of(Role.builder().name(RoleName.ROLE_EMPLOYEE).build()))
                .build();
        manager = User.builder()
                .id(20L).fullName("Mgr").email("mgr@corp.com").status(UserStatus.ACTIVE)
                .department(itDept)
                .roles(Set.of(Role.builder().name(RoleName.ROLE_MANAGER).build()))
                .build();
        activeAgent = User.builder()
                .id(30L).fullName("Agent").email("agent@corp.com").status(UserStatus.ACTIVE)
                .department(itDept)
                .roles(Set.of(Role.builder().name(RoleName.ROLE_AGENT).build()))
                .build();
    }

    // --- Section 12.1: TicketWorkflowValidatorTest ---

    @Test
    void shouldAllowNewToOpen() {
        Ticket ticket = Ticket.builder()
                .id(1L).status(TicketStatus.NEW).createdBy(employee).assignedTo(activeAgent).build();

        assertDoesNotThrow(() -> validator.validateTransition(ticket, TicketStatus.OPEN, null, manager));
    }

    @Test
    void shouldAllowOpenToInProgress() {
        Ticket ticket = Ticket.builder()
                .id(1L).status(TicketStatus.OPEN).createdBy(employee).assignedTo(activeAgent).build();

        assertDoesNotThrow(() -> validator.validateTransition(ticket, TicketStatus.IN_PROGRESS, null, activeAgent));
    }

    @Test
    void shouldRejectNewToClosed() {
        Ticket ticket = Ticket.builder()
                .id(1L).status(TicketStatus.NEW).createdBy(employee).build();

        assertThrows(IllegalStateException.class,
                () -> validator.validateTransition(ticket, TicketStatus.CLOSED, null, manager));
    }

    @Test
    void shouldRejectInvalidTransition() {
        Ticket ticket = Ticket.builder()
                .id(1L).status(TicketStatus.OPEN).createdBy(employee).assignedTo(activeAgent).build();

        assertThrows(IllegalStateException.class,
                () -> validator.validateTransition(ticket, TicketStatus.RESOLVED, "Fixed", activeAgent));
    }

    @Test
    void shouldAllowRequesterCancellationBeforeWorkStartsWithReason() {
        Ticket ticket = Ticket.builder()
                .id(1L).status(TicketStatus.NEW).createdBy(employee).build();

        assertThrows(IllegalArgumentException.class,
                () -> validator.validateTransition(ticket, TicketStatus.CANCELLED, "  ", employee));
        assertDoesNotThrow(() -> validator.validateTransition(ticket, TicketStatus.CANCELLED, "Issue resolved itself", employee));
    }

    // --- Section 12.1: AssignmentServiceTest ---

    @Test
    void shouldAssignActiveAgent() {
        TicketCategory cat = TicketCategory.builder().id(1L).name("Access").defaultDepartment(itDept).build();
        Ticket ticket = Ticket.builder()
                .id(100L).ticketNumber("TKT-100").title("VPN issue").description("Desc")
                .category(cat).priority(TicketPriority.HIGH).status(TicketStatus.NEW)
                .createdBy(employee).department(itDept).build();

        when(ticketRepository.findWithDetailsById(100L)).thenReturn(Optional.of(ticket));
        when(userRepository.findById(20L)).thenReturn(Optional.of(manager));
        when(userRepository.findById(30L)).thenReturn(Optional.of(activeAgent));
        when(userRepository.getReferenceById(20L)).thenReturn(manager);
        when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));

        TicketResponse res = ticketService.assignAgent(100L, new AssignTicketRequest(30L, "Please check"), manager);

        assertEquals(30L, res.assignedToId());
        assertEquals(TicketStatus.OPEN, res.status());
        verify(notificationService).notifyUser(eq(30L), eq(100L), anyString(), anyString(), any());
        verify(auditLogService).log(eq(20L), eq("TICKET_ASSIGNED"), eq("Ticket"), eq(100L), eq("Unassigned"), eq("Agent"));
    }

    @Test
    void shouldRejectInactiveAgent() {
        User inactiveAgent = User.builder()
                .id(31L).fullName("Inactive").status(UserStatus.INACTIVE).department(itDept)
                .roles(Set.of(Role.builder().name(RoleName.ROLE_AGENT).build()))
                .build();
        Ticket ticket = Ticket.builder()
                .id(100L).status(TicketStatus.NEW).createdBy(employee).department(itDept).build();

        when(ticketRepository.findWithDetailsById(100L)).thenReturn(Optional.of(ticket));
        when(userRepository.findById(20L)).thenReturn(Optional.of(manager));
        when(userRepository.findById(31L)).thenReturn(Optional.of(inactiveAgent));

        assertThrows(IllegalStateException.class,
                () -> ticketService.assignAgent(100L, new AssignTicketRequest(31L, null), manager));
    }

    @Test
    void shouldRejectWrongDepartmentOrNullDepartmentAgent() {
        User wrongDeptAgent = User.builder()
                .id(32L).fullName("Net Agent").status(UserStatus.ACTIVE).department(networkDept)
                .roles(Set.of(Role.builder().name(RoleName.ROLE_AGENT).build()))
                .build();
        User noDeptAgent = User.builder()
                .id(33L).fullName("Unassigned Dept Agent").status(UserStatus.ACTIVE).department(null)
                .roles(Set.of(Role.builder().name(RoleName.ROLE_AGENT).build()))
                .build();
        Ticket ticket = Ticket.builder()
                .id(100L).status(TicketStatus.NEW).createdBy(employee).department(itDept).build();

        when(ticketRepository.findWithDetailsById(100L)).thenReturn(Optional.of(ticket));
        when(userRepository.findById(20L)).thenReturn(Optional.of(manager));
        when(userRepository.findById(32L)).thenReturn(Optional.of(wrongDeptAgent));
        when(userRepository.findById(33L)).thenReturn(Optional.of(noDeptAgent));

        assertThrows(IllegalArgumentException.class,
                () -> ticketService.assignAgent(100L, new AssignTicketRequest(32L, null), manager));
        assertThrows(IllegalArgumentException.class,
                () -> ticketService.assignAgent(100L, new AssignTicketRequest(33L, null), manager));
    }
}
