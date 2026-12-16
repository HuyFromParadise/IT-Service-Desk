package com.corporation.servicedeskbe.department.service;

import com.corporation.servicedeskbe.common.exception.BusinessConflictException;
import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.department.dto.DepartmentRequest;
import com.corporation.servicedeskbe.department.dto.DepartmentResponse;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketCategoryRepository;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class DepartmentService {
    private final DepartmentRepository departmentRepository;
    private final UserRepository userRepository;
    private final TicketRepository ticketRepository;
    private final TicketCategoryRepository categoryRepository;

    @Caching(evict = {
            @CacheEvict(value = "departments", allEntries = true),
            @CacheEvict(value = "adminDashboard", allEntries = true)
    })
    @Transactional
    public DepartmentResponse createDepartment(DepartmentRequest request) {
        String cleanName = request.name().trim();
        if (departmentRepository.existsByNameIgnoreCase(cleanName)) {
            throw new IllegalArgumentException("Department already exists: " + cleanName);
        }

        Department department = Department.builder()
                .name(cleanName)
                .description(request.description())
                .build();

        return toResponse(departmentRepository.save(department));
    }

    @Cacheable(value = "departments", key = "'all'")
    @Transactional(readOnly = true)
    public List<DepartmentResponse> getAllDepartments() {
        return departmentRepository.findAll().stream()
                .map(this::toResponse)
                .toList();
    }

    @Cacheable(value = "departments", key = "#id")
    @Transactional(readOnly = true)
    public DepartmentResponse getDepartmentById(Long id) {
        return departmentRepository.findById(id)
                .map(this::toResponse)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + id));
    }

    @Caching(evict = {
            @CacheEvict(value = "departments", allEntries = true),
            @CacheEvict(value = "managerDashboard", allEntries = true)
    })
    @Transactional
    public DepartmentResponse updateDepartment(Long id, DepartmentRequest request) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + id));
        String cleanName = request.name().trim();
        if (departmentRepository.existsByNameIgnoreCaseAndIdNot(cleanName, id)) {
            throw new IllegalArgumentException("Department already exists: " + cleanName);
        }

        department.setName(cleanName);
        department.setDescription(request.description());

        return toResponse(departmentRepository.save(department));
    }

    @Caching(evict = {
            @CacheEvict(value = "departments", allEntries = true),
            @CacheEvict(value = "adminDashboard", allEntries = true),
            @CacheEvict(value = "managerDashboard", allEntries = true)
    })
    @Transactional
    public void deleteDepartment(Long id) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + id));
        if (userRepository.existsByDepartmentId(id)) {
            throw new BusinessConflictException("Cannot delete department because users are still assigned to it");
        }
        if (ticketRepository.existsByDepartmentId(id)) {
            throw new BusinessConflictException("Cannot delete department because tickets still reference it");
        }
        if (categoryRepository.existsByDefaultDepartmentId(id)) {
            throw new BusinessConflictException("Cannot delete department because ticket categories still reference it");
        }
        departmentRepository.delete(department);
    }

    private DepartmentResponse toResponse(Department dept) {
        return new DepartmentResponse(
                dept.getId(),
                dept.getName(),
                dept.getDescription(),
                dept.getUsers() != null ? dept.getUsers().size() : 0,
                dept.getCreatedAt(),
                dept.getUpdatedAt()
        );
    }
}
