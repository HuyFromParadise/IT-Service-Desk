package com.corporation.servicedeskbe.ticket.service;

import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.ticket.dto.CategoryRequest;
import com.corporation.servicedeskbe.ticket.dto.CategoryResponse;
import com.corporation.servicedeskbe.ticket.entity.TicketCategory;
import com.corporation.servicedeskbe.ticket.repository.TicketCategoryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class TicketCategoryService {

    private final TicketCategoryRepository categoryRepository;
    private final DepartmentRepository departmentRepository;

    @Cacheable(value = "categories", key = "#includeInactive ? 'all' : 'active'")
    @Transactional(readOnly = true)
    public List<CategoryResponse> getCategories(boolean includeInactive) {
        List<TicketCategory> categories = includeInactive
                ? categoryRepository.findAll()
                : categoryRepository.findByActiveTrue();
        return categories.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public CategoryResponse getCategoryById(Long id) {
        TicketCategory category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found with id: " + id));
        return toResponse(category);
    }

    @CacheEvict(value = "categories", allEntries = true)
    @Transactional
    public CategoryResponse createCategory(CategoryRequest request) {
        String cleanName = request.name().trim();
        if (categoryRepository.existsByNameIgnoreCase(cleanName)) {
            throw new IllegalArgumentException("Category already exists: " + cleanName);
        }

        Department department = resolveDepartment(request.defaultDepartmentId());
        TicketCategory category = TicketCategory.builder()
                .name(cleanName)
                .description(request.description())
                .defaultDepartment(department)
                .active(request.active() == null || request.active())
                .build();

        return toResponse(categoryRepository.save(category));
    }

    @CacheEvict(value = "categories", allEntries = true)
    @Transactional
    public CategoryResponse updateCategory(Long id, CategoryRequest request) {
        TicketCategory category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found with id: " + id));

        String cleanName = request.name().trim();
        if (categoryRepository.existsByNameIgnoreCaseAndIdNot(cleanName, id)) {
            throw new IllegalArgumentException("Category already exists: " + cleanName);
        }

        category.setName(cleanName);
        category.setDescription(request.description());
        category.setDefaultDepartment(resolveDepartment(request.defaultDepartmentId()));
        if (request.active() != null) {
            category.setActive(request.active());
        }

        return toResponse(categoryRepository.save(category));
    }

    @CacheEvict(value = "categories", allEntries = true)
    @Transactional
    public CategoryResponse updateCategoryStatus(Long id, boolean active) {
        TicketCategory category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found with id: " + id));
        category.setActive(active);
        return toResponse(categoryRepository.save(category));
    }

    private Department resolveDepartment(Long departmentId) {
        if (departmentId == null) return null;
        return departmentRepository.findById(departmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found with id: " + departmentId));
    }

    private CategoryResponse toResponse(TicketCategory c) {
        return new CategoryResponse(
                c.getId(),
                c.getName(),
                c.getDescription(),
                c.getDefaultDepartment() != null ? c.getDefaultDepartment().getId() : null,
                c.getDefaultDepartment() != null ? c.getDefaultDepartment().getName() : null,
                c.isActive(),
                c.getCreatedAt()
        );
    }
}
