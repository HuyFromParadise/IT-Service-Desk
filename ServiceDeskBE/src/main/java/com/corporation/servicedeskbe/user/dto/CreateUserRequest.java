package com.corporation.servicedeskbe.user.dto;

import com.corporation.servicedeskbe.common.enums.RoleName;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record CreateUserRequest(
        @NotBlank @Size(max = 150) String fullName,
        @NotBlank @Email String email,
        @NotBlank @Size(min = 8) String password,
        Long departmentId,
        Set<RoleName> roles // Defaults to ROLE_EMPLOYEE if null/empty
) {}