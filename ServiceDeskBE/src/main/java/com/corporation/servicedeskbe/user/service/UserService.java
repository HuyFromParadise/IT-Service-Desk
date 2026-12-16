package com.corporation.servicedeskbe.user.service;

import com.corporation.servicedeskbe.audit.service.AuditLogService;
import com.corporation.servicedeskbe.auth.repository.RefreshTokenRepository;
import com.corporation.servicedeskbe.common.enums.RoleName;
import com.corporation.servicedeskbe.common.enums.UserStatus;
import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.role.entity.Role;
import com.corporation.servicedeskbe.role.repository.RoleRepository;
import com.corporation.servicedeskbe.user.dto.*;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Caching;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class UserService {
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final DepartmentRepository departmentRepository;
    private final AuditLogService auditLogService;

    @Caching(evict = {
            @CacheEvict(value = "adminDashboard", allEntries = true),
            @CacheEvict(value = "managerDashboard", allEntries = true),
            @CacheEvict(value = "departments", allEntries = true)
    })
    @Transactional
    public UserDetailResponse createUser(CreateUserRequest request, User actor) {
        String normalizedEmail = request.email().toLowerCase().trim();
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException("Email already exists");
        }
        Department department = resolveDepartment(request.departmentId());
        Set<RoleName> requestRoles = (request.roles() == null || request.roles().isEmpty())
                ? Set.of(RoleName.ROLE_EMPLOYEE)
                : request.roles();

        Set<Role> roles = resolveRoles(requestRoles);

        User user = User.builder()
                .fullName(request.fullName().trim())
                .email(normalizedEmail)
                .password(passwordEncoder.encode(request.password()))
                .status(UserStatus.ACTIVE)
                .department(department)
                .roles(roles)
                .build();

        User saved = userRepository.save(user);
        Long actorId = actor != null ? actor.getId() : null;
        auditLogService.log(actorId, "USER_CREATED", "User", saved.getId(), null, saved.getEmail());
        return toDetailResponse(saved);
    }

    @Transactional(readOnly = true)
    public Page<UserDetailResponse> getUsers(Pageable pageable) {
        return userRepository.findAll(pageable).map(this::toDetailResponse);
    }

    @Transactional(readOnly = true)
    public Page<UserDetailResponse> findAll(Pageable pageable) {
        return userRepository.findAll(pageable).map(this::toDetailResponse);
    }

    @Transactional(readOnly = true)
    public UserDetailResponse getUserById(Long id, User currentUser) {
        boolean isSelf = currentUser.getId().equals(id);
        boolean isPrivileged = currentUser.hasRole("ADMIN") || currentUser.hasRole("MANAGER");

        if (!isSelf && !isPrivileged) {
            throw new AccessDeniedException("You can only access your own user profiles");
        }

        User target = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + id));

        if (!isSelf && currentUser.hasRole("MANAGER") && !currentUser.hasRole("ADMIN")) {
            User managerEntity = userRepository.findById(currentUser.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Current user not found"));
            Long managerDeptId = managerEntity.getDepartment() != null ? managerEntity.getDepartment().getId() : null;
            Long targetDeptId = target.getDepartment() != null ? target.getDepartment().getId() : null;

            if (managerDeptId == null || !managerDeptId.equals(targetDeptId)) {
                throw new AccessDeniedException("Managers can only view users within their own department");
            }
        }
        return toDetailResponse(target);
    }

    @Caching(evict = {
            @CacheEvict(value = "departments", allEntries = true),
            @CacheEvict(value = "managerDashboard", allEntries = true)
    })
    @Transactional
    public UserDetailResponse updateUser(Long id, UpdateUserRequest request, User currentUser) {
        boolean isSelf = currentUser.getId().equals(id);
        boolean isAdmin = currentUser.hasRole("ADMIN");

        if (!isSelf && !isAdmin) {
            throw new AccessDeniedException("You are not authorized to update this user");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + id));

        String normalizedEmail = request.email().toLowerCase().trim();
        if (!user.getEmail().equalsIgnoreCase(normalizedEmail) && userRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException("Email is already in use: " + normalizedEmail);
        }

        user.setFullName(request.fullName().trim());
        user.setEmail(normalizedEmail);

        // Only ADMIN can reassign a user's department
        if (isAdmin) {
            user.setDepartment(resolveDepartment(request.departmentId()));
        }

        return toDetailResponse(userRepository.save(user));
    }

    @Caching(evict = {
            @CacheEvict(value = "adminDashboard", allEntries = true),
            @CacheEvict(value = "managerDashboard", allEntries = true)
    })
    @Transactional
    public UserDetailResponse updateUserStatus(Long id, UpdateUserStatusRequest request, User actor) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + id));

        String oldStatus = user.getStatus().name();
        user.setStatus(request.status());
        User saved = userRepository.save(user);

        // Revoke active sessions immediately if user is deactivated or locked
        if (request.status() != UserStatus.ACTIVE) {
            refreshTokenRepository.revokeAllActiveTokensByUserId(id);
        }

        Long actorId = actor != null ? actor.getId() : null;
        auditLogService.log(actorId, "USER_STATUS_CHANGED", "User", saved.getId(), oldStatus, request.status().name());
        return toDetailResponse(saved);
    }

    @CacheEvict(value = "managerDashboard", allEntries = true)
    @Transactional
    public UserDetailResponse updateUserRoles(Long id, UpdateUserRolesRequest request, User actor) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + id));

        String oldRoles = user.getRoles().stream()
                .map(r -> r.getName().name())
                .sorted()
                .collect(Collectors.joining(","));

        user.setRoles(resolveRoles(request.roles()));
        User saved = userRepository.save(user);

        String newRoles = saved.getRoles().stream()
                .map(r -> r.getName().name())
                .sorted()
                .collect(Collectors.joining(","));

        Long actorId = actor != null ? actor.getId() : null;
        auditLogService.log(actorId, "USER_ROLES_CHANGED", "User", saved.getId(), oldRoles, newRoles);
        return toDetailResponse(saved);
    }

    /** Business rule: MANAGER can view their department's agents; activeOnly=true filters assignable agents */
    @Transactional(readOnly = true)
    public List<UserDetailResponse> getDepartmentAgents(Long departmentId, boolean activeOnly, User currentUser) {
        if (!currentUser.hasRole("ADMIN")) {
            User manager = userRepository.findById(currentUser.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Current user not found"));
            if (manager.getDepartment() == null || !manager.getDepartment().getId().equals(departmentId)) {
                throw new AccessDeniedException("Managers can only view agents in their own department");
            }
        }

        return userRepository.findAgentsByDepartment(departmentId, RoleName.ROLE_AGENT, activeOnly)
                .stream()
                .map(this::toDetailResponse)
                .toList();
    }

    private Department resolveDepartment(Long departmentId) {
        if (departmentId == null) return null;
        return departmentRepository.findById(departmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found with id: " + departmentId));
    }

    private Set<Role> resolveRoles(Set<RoleName> roleNames) {
        return roleNames.stream()
                .map(name -> roleRepository.findByName(name)
                        .orElseThrow(() -> new IllegalArgumentException("Role not found: " + name)))
                .collect(Collectors.toSet());
    }

    private UserDetailResponse toDetailResponse(User user) {
        Set<String> roleNames = user.getRoles().stream()
                .map(r -> r.getName().name())
                .collect(Collectors.toSet());

        return new UserDetailResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getStatus(),
                user.getDepartment() != null ? user.getDepartment().getId() : null,
                user.getDepartment() != null ? user.getDepartment().getName() : null,
                roleNames
        );
    }
}
