package com.corporation.servicedeskbe.ticket.controller;

import com.corporation.servicedeskbe.ticket.dto.CategoryRequest;
import com.corporation.servicedeskbe.ticket.dto.CategoryResponse;
import com.corporation.servicedeskbe.ticket.service.TicketCategoryService;
import com.corporation.servicedeskbe.user.entity.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/categories")
@RequiredArgsConstructor
public class TicketCategoryController {

    private final TicketCategoryService categoryService;

    @GetMapping
    public ResponseEntity<List<CategoryResponse>> getCategories(
            @RequestParam(defaultValue = "false") boolean includeInactive,
            @AuthenticationPrincipal User currentUser) {
        boolean showInactive = includeInactive && currentUser != null && currentUser.hasRole("ADMIN");
        return ResponseEntity.ok(categoryService.getCategories(showInactive));
    }

    @GetMapping("/{id}")
    public ResponseEntity<CategoryResponse> getCategoryById(@PathVariable Long id) {
        return ResponseEntity.ok(categoryService.getCategoryById(id));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<CategoryResponse> createCategory(@Valid @RequestBody CategoryRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(categoryService.createCategory(request));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<CategoryResponse> updateCategory(@PathVariable Long id,
                                                           @Valid @RequestBody CategoryRequest request) {
        return ResponseEntity.ok(categoryService.updateCategory(id, request));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PatchMapping("/{id}/status")
    public ResponseEntity<CategoryResponse> updateCategoryStatus(@PathVariable Long id,
                                                                 @RequestParam boolean active) {
        return ResponseEntity.ok(categoryService.updateCategoryStatus(id, active));
    }
}
