package com.corporation.servicedeskbe.user.dto;

import com.corporation.servicedeskbe.common.enums.RoleName;
import jakarta.validation.constraints.NotEmpty;

import java.util.Set;

public record UpdateUserRolesRequest(
        @NotEmpty Set<RoleName> roles
) {}