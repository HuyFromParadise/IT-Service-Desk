package com.corporation.servicedeskbe.listener;

import com.corporation.servicedeskbe.security.CustomUserDetailsService;
import com.corporation.servicedeskbe.security.JwtService;
import com.corporation.servicedeskbe.ticket.service.TicketAccessService;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.NonNull;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
@RequiredArgsConstructor
public class WebSocketAuthChannelInterceptor implements ChannelInterceptor {

    private static final Pattern TICKET_TOPIC = Pattern.compile("^/topic/tickets/(\\d+)$");
    private static final Pattern DEPARTMENT_TOPIC = Pattern.compile("^/topic/departments/(\\d+)$");

    private final JwtService jwtTokenProvider;
    private final CustomUserDetailsService userDetailsService;
    private final TicketAccessService ticketAccessService;
    private final UserRepository userRepository;

    @Override
    public Message<?> preSend(@NonNull Message<?> message, @NonNull MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null) return message;

        if (StompCommand.CONNECT.equals(accessor.getCommand())) {
            authenticateConnection(accessor);
        } else if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            authorizeSubscription(accessor);
        }

        return message;
    }

    private void authenticateConnection(StompHeaderAccessor accessor) {
        String authHeader = accessor.getFirstNativeHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            throw new AccessDeniedException("Missing Bearer token in STOMP CONNECT");
        }

        String token = authHeader.substring(7);
        if (!jwtTokenProvider.validateToken(token)) {
            throw new AccessDeniedException("Invalid or expired JWT in STOMP CONNECT");
        }

        String email = jwtTokenProvider.getEmailFromToken(token);
        UserDetails userDetails = userDetailsService.loadUserByUsername(email);
        if (!userDetails.isEnabled() || !userDetails.isAccountNonLocked()) {
            throw new AccessDeniedException("User account is inactive or locked");
        }

        UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(userDetails, null, userDetails.getAuthorities());
        accessor.setUser(authentication);
    }

    private void authorizeSubscription(StompHeaderAccessor accessor) {
        Principal principal = accessor.getUser();
        if (!(principal instanceof Authentication auth) || !(auth.getPrincipal() instanceof User currentUser)) {
            throw new AccessDeniedException("Unauthenticated WebSocket subscription rejected");
        }

        String destination = accessor.getDestination();
        if (destination == null) return;

        // 1. Private user queue (/user/queue/notifications) -> Spring maps automatically to Principal.getName()
        if (destination.equals("/user/queue/notifications")) {
            return;
        }

        // 2. Ticket live updates (/topic/tickets/{ticketId}) -> must be authorized participant
        Matcher ticketMatcher = TICKET_TOPIC.matcher(destination);
        if (ticketMatcher.matches()) {
            Long ticketId = Long.parseLong(ticketMatcher.group(1));
            ticketAccessService.getAuthorizedTicket(ticketId, currentUser); // Throws AccessDeniedException if unauthorized
            return;
        }

        // 3. Department queue (/topic/departments/{departmentId}) -> ADMIN or staff in that department
        Matcher deptMatcher = DEPARTMENT_TOPIC.matcher(destination);
        if (deptMatcher.matches()) {
            Long departmentId = Long.parseLong(deptMatcher.group(1));
            if (currentUser.hasRole("ADMIN")) return;

            boolean isStaff = currentUser.hasRole("MANAGER") || currentUser.hasRole("AGENT");
            Long userDeptId = userRepository.findById(currentUser.getId())
                    .map(u -> u.getDepartment() != null ? u.getDepartment().getId() : null)
                    .orElse(null);

            if (!isStaff || userDeptId == null || !userDeptId.equals(departmentId)) {
                throw new AccessDeniedException("Not authorized to subscribe to department topic: " + departmentId);
            }
            return;
        }

        throw new AccessDeniedException("Subscription to destination is not permitted: " + destination);
    }
}