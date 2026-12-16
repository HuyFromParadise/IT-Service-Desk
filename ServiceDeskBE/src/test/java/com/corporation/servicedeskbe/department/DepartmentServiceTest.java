package com.corporation.servicedeskbe.department;

import com.corporation.servicedeskbe.common.exception.BusinessConflictException;
import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.department.dto.DepartmentRequest;
import com.corporation.servicedeskbe.department.dto.DepartmentResponse;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.department.service.DepartmentService;
import com.corporation.servicedeskbe.ticket.repository.TicketCategoryRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DepartmentServiceTest {

    @Mock private DepartmentRepository departmentRepository;
    @Mock private UserRepository userRepository;
    @Mock private TicketRepository ticketRepository;
    @Mock private TicketCategoryRepository categoryRepository;

    @Test
    void createDepartment_shouldSaveEntityAndReturnPersistedId() {
        when(departmentRepository.existsByNameIgnoreCase("Security Ops")).thenReturn(false);
        when(departmentRepository.save(any(Department.class))).thenAnswer(inv -> {
            Department d = inv.getArgument(0);
            d.setId(42L);
            return d;
        });

        DepartmentService service = new DepartmentService(
                departmentRepository, userRepository, ticketRepository, categoryRepository
        );
        DepartmentResponse res = service.createDepartment(new DepartmentRequest("  Security Ops  ", "SOC team"));

        verify(departmentRepository, times(1)).save(any(Department.class));
        assertEquals(42L, res.id());
        assertEquals("Security Ops", res.name());
    }

    @Test
    void updateDepartment_shouldAllowUpdatingDescriptionWithoutChangingName() {
        Department existing = Department.builder().id(7L).name("IT Support").description("Old desc").build();
        when(departmentRepository.findById(7L)).thenReturn(Optional.of(existing));
        when(departmentRepository.existsByNameIgnoreCaseAndIdNot("IT Support", 7L)).thenReturn(false);
        when(departmentRepository.save(any(Department.class))).thenAnswer(inv -> inv.getArgument(0));

        DepartmentService service = new DepartmentService(
                departmentRepository, userRepository, ticketRepository, categoryRepository
        );
        DepartmentResponse res = service.updateDepartment(7L, new DepartmentRequest("IT Support", "Updated desc"));

        assertEquals("Updated desc", res.description());
        verify(departmentRepository).save(existing);
    }

    @Test
    void deleteDepartment_shouldRejectWhenTicketsExistInDepartment() {
        Department existing = Department.builder().id(7L).name("IT Support").build();
        when(departmentRepository.findById(7L)).thenReturn(Optional.of(existing));
        when(userRepository.existsByDepartmentId(7L)).thenReturn(false);
        when(ticketRepository.existsByDepartmentId(7L)).thenReturn(true);

        DepartmentService service = new DepartmentService(
                departmentRepository, userRepository, ticketRepository, categoryRepository
        );

        assertThrows(BusinessConflictException.class, () -> service.deleteDepartment(7L));
        verify(departmentRepository, never()).delete(any());
    }

    @Test
    void getDepartmentById_shouldThrowResourceNotFoundWhenMissing() {
        when(departmentRepository.findById(999L)).thenReturn(Optional.empty());
        DepartmentService service = new DepartmentService(
                departmentRepository, userRepository, ticketRepository, categoryRepository
        );

        assertThrows(ResourceNotFoundException.class, () -> service.getDepartmentById(999L));
    }
}
