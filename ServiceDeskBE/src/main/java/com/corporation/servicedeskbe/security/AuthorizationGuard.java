package com.corporation.servicedeskbe.security;

import com.corporation.servicedeskbe.common.enums.UserStatus;
import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

@Component
public class AuthorizationGuard {

    private final UserRepository userRepository;

    public AuthorizationGuard(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public void verifySelfOrPrivileged(Long targetUserId, User currentUser) {
        boolean isOwner = currentUser.getId().equals(targetUserId);
        boolean isPrivileged = currentUser.hasRole("ADMIN") || currentUser.hasRole("MANAGER");

        if (!isOwner && !isPrivileged) {
            throw new AccessDeniedException("You do not have permission to access this resource");
        }
    }

    public User validateAssignableAgent(Long agentId) {
        User agent = userRepository.findById(agentId)
                .orElseThrow(() -> new ResourceNotFoundException("Agent not found with id: " + agentId));

        if (!agent.hasRole("AGENT")) {
            throw new IllegalArgumentException("Selected user does not have the AGENT role");
        }
        if (agent.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("Inactive or locked agents cannot receive new ticket assignments");
        }
        return agent;
    }
}