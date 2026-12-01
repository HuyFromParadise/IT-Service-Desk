package com.corporation.servicedeskbe.user.dto;

import com.corporation.servicedeskbe.common.enums.UserStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateUserStatusRequest(
        @NotNull UserStatus status // ACTIVE, INACTIVE, LOCKED
) {}