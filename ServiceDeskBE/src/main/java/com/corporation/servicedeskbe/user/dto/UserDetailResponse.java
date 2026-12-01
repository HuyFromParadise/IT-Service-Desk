package com.corporation.servicedeskbe.user.dto;

import com.corporation.servicedeskbe.common.enums.UserStatus;

import java.util.Set;

public record UserDetailResponse(
        Long id,
        String fullName,
        String email,
        UserStatus status,
        Long departmentId,
        String departmentName,
        Set<String> roles
) {}
