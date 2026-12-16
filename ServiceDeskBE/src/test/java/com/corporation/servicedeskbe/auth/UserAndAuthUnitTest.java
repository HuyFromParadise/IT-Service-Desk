package com.corporation.servicedeskbe.auth;

import com.corporation.servicedeskbe.audit.service.AuditLogService;
import com.corporation.servicedeskbe.auth.dto.AuthResponse;
import com.corporation.servicedeskbe.auth.dto.RefreshTokenRequest;
import com.corporation.servicedeskbe.auth.entity.RefreshToken;
import com.corporation.servicedeskbe.auth.repository.RefreshTokenRepository;
import com.corporation.servicedeskbe.auth.service.AuthService;
import com.corporation.servicedeskbe.common.enums.RoleName;
import com.corporation.servicedeskbe.common.enums.UserStatus;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.role.entity.Role;
import com.corporation.servicedeskbe.role.repository.RoleRepository;
import com.corporation.servicedeskbe.security.CustomUserDetailsService;
import com.corporation.servicedeskbe.security.JwtService;
import com.corporation.servicedeskbe.security.UserPrincipal;
import com.corporation.servicedeskbe.user.dto.CreateUserRequest;
import com.corporation.servicedeskbe.user.dto.UserDetailResponse;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import com.corporation.servicedeskbe.user.service.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserAndAuthUnitTest {

    @Mock private UserRepository userRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private DepartmentRepository departmentRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private JwtService jwtService;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private AuditLogService auditLogService;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Test
    void userHasRole_shouldMatchEnumRoleNamesProperly() {
        User admin = User.builder()
                .id(1L)
                .email("admin@corp.com")
                .password("hashed")
                .roles(Set.of(Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build()))
                .build();

        assertTrue(admin.hasRole("ADMIN"), "hasRole('ADMIN') should match ROLE_ADMIN");
        assertTrue(admin.hasRole("ROLE_ADMIN"), "hasRole('ROLE_ADMIN') should match ROLE_ADMIN");
        assertFalse(admin.hasRole("MANAGER"), "hasRole('MANAGER') should be false for ADMIN-only user");
    }

    @Test
    void customUserDetailsService_shouldReturnUserEntityWithCredentialsAndAuthorities() {
        User user = User.builder()
                .id(10L)
                .fullName("Jane Employee")
                .email("jane@corp.com")
                .password("$2a$10$hashedPassword")
                .status(UserStatus.ACTIVE)
                .roles(Set.of(Role.builder().id(2L).name(RoleName.ROLE_EMPLOYEE).build()))
                .build();
        when(userRepository.findByEmail("jane@corp.com")).thenReturn(Optional.of(user));

        CustomUserDetailsService service = new CustomUserDetailsService(userRepository);
        UserDetails loaded = service.loadUserByUsername("jane@corp.com");

        assertInstanceOf(User.class, loaded, "Principal must be User for @AuthenticationPrincipal User injection");
        assertEquals("jane@corp.com", loaded.getUsername());
        assertEquals("$2a$10$hashedPassword", loaded.getPassword());
        assertEquals(1, loaded.getAuthorities().size());

        UserPrincipal wrapper = new UserPrincipal(user);
        assertEquals("jane@corp.com", wrapper.getUsername());
        assertEquals("$2a$10$hashedPassword", wrapper.getPassword());
        assertEquals(1, wrapper.getAuthorities().size());
        assertTrue(wrapper.isEnabled());
        assertTrue(wrapper.isAccountNonLocked());
    }

    @Test
    void userServiceCreateUser_shouldEncodePasswordPersistUserAndDefaultToEmployeeRole() {
        Role employeeRole = Role.builder().id(2L).name(RoleName.ROLE_EMPLOYEE).build();
        when(userRepository.existsByEmail("new.user@corp.com")).thenReturn(false);
        when(roleRepository.findByName(RoleName.ROLE_EMPLOYEE)).thenReturn(Optional.of(employeeRole));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(99L);
            return u;
        });

        UserService userService = new UserService(
                userRepository, roleRepository, refreshTokenRepository,
                passwordEncoder, departmentRepository, auditLogService
        );
        User adminActor = User.builder().id(1L).email("admin@corp.com").build();

        UserDetailResponse created = userService.createUser(
                new CreateUserRequest("New User", "  New.User@Corp.com ", "Secret123!", null, null),
                adminActor
        );

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository, times(1)).save(captor.capture());

        User savedUser = captor.getValue();
        assertEquals("new.user@corp.com", savedUser.getEmail());
        assertNotEquals("Secret123!", savedUser.getPassword());
        assertTrue(passwordEncoder.matches("Secret123!", savedUser.getPassword()));
        assertEquals(99L, created.id());
        assertTrue(created.roles().contains("ROLE_EMPLOYEE"));
        verify(auditLogService).log(eq(1L), eq("USER_CREATED"), eq("User"), eq(99L), isNull(), eq("new.user@corp.com"));
    }

    @Test
    void userServiceGetUserById_shouldAllowManagerInSameDepartment() {
        Department dept = Department.builder().id(5L).name("IT Support").build();
        User manager = User.builder()
                .id(1L).fullName("Boss").email("manager@corp.com").password("x")
                .department(dept)
                .roles(Set.of(Role.builder().id(3L).name(RoleName.ROLE_MANAGER).build()))
                .build();
        User agent = User.builder()
                .id(2L).fullName("Agent").email("agent@corp.com").password("x")
                .department(dept)
                .roles(Set.of(Role.builder().id(4L).name(RoleName.ROLE_AGENT).build()))
                .build();

        when(userRepository.findById(2L)).thenReturn(Optional.of(agent));
        when(userRepository.findById(1L)).thenReturn(Optional.of(manager));

        UserService userService = new UserService(
                userRepository, roleRepository, refreshTokenRepository,
                passwordEncoder, departmentRepository, auditLogService
        );

        UserDetailResponse res = userService.getUserById(2L, manager);
        assertEquals("agent@corp.com", res.email());
    }

    @Test
    void refreshTokenReuse_shouldRevokeAllActiveSessionsAndReject() {
        User user = User.builder().id(77L).email("emp@corp.com").build();
        RefreshToken revokedToken = RefreshToken.builder()
                .id(1L)
                .user(user)
                .tokenHash("hash-old")
                .expiresAt(Instant.now().plusSeconds(3600))
                .revoked(true)
                .build();

        when(jwtService.hashRefreshToken("old-raw-token")).thenReturn("hash-old");
        when(refreshTokenRepository.findByTokenHash("hash-old")).thenReturn(Optional.of(revokedToken));

        AuthService authService = new AuthService(
                userRepository, roleRepository, departmentRepository, refreshTokenRepository,
                passwordEncoder, jwtService, authenticationManager, auditLogService
        );
        ReflectionTestUtils.setField(authService, "refreshExpirationMs", 604800000L);

        assertThrows(BadCredentialsException.class,
                () -> authService.refresh(new RefreshTokenRequest("old-raw-token")));

        verify(refreshTokenRepository).revokeAllActiveTokensByUserId(77L);
    }

    @Test
    void refreshTokenRotation_shouldRevokeOldTokenAndIssueNewPair() {
        User user = User.builder()
                .id(77L).email("emp@corp.com")
                .roles(Set.of(Role.builder().id(2L).name(RoleName.ROLE_EMPLOYEE).build()))
                .build();
        RefreshToken validToken = RefreshToken.builder()
                .id(1L)
                .user(user)
                .tokenHash("hash-valid")
                .expiresAt(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();

        when(jwtService.hashRefreshToken("valid-raw")).thenReturn("hash-valid");
        when(jwtService.hashRefreshToken(argThat(arg -> !"valid-raw".equals(arg)))).thenReturn("hash-rotated");
        when(jwtService.generateAccessToken(user)).thenReturn("new-jwt");
        when(jwtService.getAccessExpirationSeconds()).thenReturn(900L);
        when(refreshTokenRepository.findByTokenHash("hash-valid")).thenReturn(Optional.of(validToken));

        AuthService authService = new AuthService(
                userRepository, roleRepository, departmentRepository, refreshTokenRepository,
                passwordEncoder, jwtService, authenticationManager, auditLogService
        );
        ReflectionTestUtils.setField(authService, "refreshExpirationMs", 604800000L);

        AuthResponse response = authService.refresh(new RefreshTokenRequest("valid-raw"));

        assertTrue(validToken.isRevoked());
        assertEquals("new-jwt", response.accessToken());
        assertNotNull(response.refreshToken());
        verify(refreshTokenRepository, times(2)).save(any(RefreshToken.class));
    }
}
