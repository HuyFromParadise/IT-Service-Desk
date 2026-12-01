package com.corporation.servicedeskbe.auth.dto;

import java.util.Set;

public record UserResponse(
        Long id,
        String fullName,
        String email,
        String status,
        String departmentName,
        Set<String> roles
) {}