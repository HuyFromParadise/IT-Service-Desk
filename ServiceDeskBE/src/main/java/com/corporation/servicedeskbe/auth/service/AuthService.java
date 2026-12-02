package com.corporation.servicedeskbe.auth.service;

import com.corporation.servicedeskbe.auth.dto.*;
import com.corporation.servicedeskbe.auth.entity.RefreshToken;
import com.corporation.servicedeskbe.auth.repository.RefreshTokenRepository;
import com.corporation.servicedeskbe.common.enums.RoleName;
import com.corporation.servicedeskbe.common.enums.UserStatus;
import com.corporation.servicedeskbe.department.entity.Department;
import com.corporation.servicedeskbe.department.repository.DepartmentRepository;
import com.corporation.servicedeskbe.role.entity.Role;
import com.corporation.servicedeskbe.role.repository.RoleRepository;
import com.corporation.servicedeskbe.security.JwtService;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AuthService {
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final DepartmentRepository departmentRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;

    @Value("${jwt.refresh-token-expiration-ms}")
    private Long refreshExpirationMs;

    @Transactional
    public UserResponse register(RegisterRequest request){
        if(userRepository.existsByEmail(request.email())){
            throw new IllegalArgumentException("Email is already registered");
        }

        Role defaultRole = roleRepository.findByName(RoleName.ROLE_USER)
                .orElseThrow(() -> new IllegalArgumentException("Default role ROLE_USER not found"));

        Department department = null;

        if(request.departmentId() != null){
            department = departmentRepository.findById(request.departmentId())
                    .orElseThrow(() -> new IllegalArgumentException("Department not found"));
        }

        User user = User.builder()
                .fullName(request.fullName())
                .email(request.email().toLowerCase().trim())
                .password(passwordEncoder.encode(request.password()))
                .status(UserStatus.ACTIVE)
                .roles(Set.of(defaultRole))
                .department(department)
                .build();

        User saved = userRepository.save(user);
        return toUserResponse(saved);
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.email().toLowerCase().trim(), request.password())
        );

        User user = userRepository.findByEmail(request.email().toLowerCase().trim())
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        return issueTokenPair(user);
    }

    @Transactional
    public AuthResponse refresh(RefreshTokenRequest request) {
        String tokenHash = jwtService.hashRefreshToken(request.refreshToken());
        RefreshToken storedToken = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token"));

        if (storedToken.isRevoked() || storedToken.getExpiresAt().isBefore(Instant.now())) {
            // Reuse detection: revoke all active tokens for this user if a revoked token is presented
            refreshTokenRepository.revokeAllActiveTokensByUserId(storedToken.getUser().getId());
            throw new BadCredentialsException("Refresh token expired or revoked");
        }

        // Rotate token: revoke current and issue a fresh pair
        storedToken.setRevoked(true);
        refreshTokenRepository.save(storedToken);

        return issueTokenPair(storedToken.getUser());
    }

    @Transactional
    public void logout(RefreshTokenRequest request) {
        String tokenHash = jwtService.hashRefreshToken(request.refreshToken());
        refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(token -> {
            token.setRevoked(true);
            refreshTokenRepository.save(token);
        });
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));
        return toUserResponse(user);
    }

    private AuthResponse issueTokenPair(User user) {
        String accessToken = jwtService.generateAccessToken(user);
        String rawRefreshToken = UUID.randomUUID().toString();

        RefreshToken refreshTokenEntity = RefreshToken.builder()
                .user(user)
                .tokenHash(jwtService.hashRefreshToken(rawRefreshToken))
                .expiresAt(Instant.now().plusMillis(refreshExpirationMs))
                .revoked(false)
                .build();
        refreshTokenRepository.save(refreshTokenEntity);

        return new AuthResponse(
                accessToken,
                rawRefreshToken,
                "Bearer",
                jwtService.getAccessExpirationSeconds()
        );
    }

    private UserResponse toUserResponse(User user) {
        Set<String> roles = user.getRoles().stream()
                .map(r -> r.getName().name())
                .collect(Collectors.toSet());

        return new UserResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getStatus().name(),
                user.getDepartment() != null ? user.getDepartment().getName() : null,
                roles
        );
    }
}
