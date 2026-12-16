package com.corporation.servicedeskbe.user.controller;

import com.corporation.servicedeskbe.user.dto.*;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<UserDetailResponse> createUser(@Valid @RequestBody CreateUserRequest request,
                                                         @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userService.createUser(request, currentUser));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public ResponseEntity<Page<UserDetailResponse>> getUsers(
            @PageableDefault(size = 10, sort = "id") Pageable pageable) {
        return ResponseEntity.ok(userService.getUsers(pageable));
    }

    @GetMapping("/me")
    public ResponseEntity<UserDetailResponse> getMe(@AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(userService.getUserById(currentUser.getId(), currentUser));
    }

    @GetMapping("/{id}")
    public ResponseEntity<UserDetailResponse> getUserById(@PathVariable Long id,
                                                          @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(userService.getUserById(id, currentUser));
    }

    @PutMapping("/{id}")
    public ResponseEntity<UserDetailResponse> updateUser(@PathVariable Long id,
                                                         @Valid @RequestBody UpdateUserRequest request,
                                                         @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(userService.updateUser(id, request, currentUser));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PatchMapping("/{id}/status")
    public ResponseEntity<UserDetailResponse> updateUserStatus(@PathVariable Long id,
                                                               @Valid @RequestBody UpdateUserStatusRequest request,
                                                               @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(userService.updateUserStatus(id, request, currentUser));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PatchMapping("/{id}/roles")
    public ResponseEntity<UserDetailResponse> updateUserRoles(@PathVariable Long id,
                                                              @Valid @RequestBody UpdateUserRolesRequest request,
                                                              @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(userService.updateUserRoles(id, request, currentUser));
    }

    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    @GetMapping("/department/{departmentId}/agents")
    public ResponseEntity<List<UserDetailResponse>> getDepartmentAgents(
            @PathVariable Long departmentId,
            @RequestParam(defaultValue = "true") boolean activeOnly,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(userService.getDepartmentAgents(departmentId, activeOnly, currentUser));
    }
}
