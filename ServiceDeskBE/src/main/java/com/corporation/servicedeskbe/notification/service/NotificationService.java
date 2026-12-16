package com.corporation.servicedeskbe.notification.service;

import com.corporation.servicedeskbe.common.enums.NotificationType;
import com.corporation.servicedeskbe.common.exception.ResourceNotFoundException;
import com.corporation.servicedeskbe.notification.dto.NotificationResponse;
import com.corporation.servicedeskbe.notification.dto.TopicBroadcastEvent;
import com.corporation.servicedeskbe.notification.dto.UserNotificationCreatedEvent;
import com.corporation.servicedeskbe.notification.entity.Notification;
import com.corporation.servicedeskbe.notification.repository.NotificationRepository;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import com.corporation.servicedeskbe.ticket.repository.TicketRepository;
import com.corporation.servicedeskbe.user.entity.User;
import com.corporation.servicedeskbe.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final TicketRepository ticketRepository;
    private final ApplicationEventPublisher eventPublisher;

    /**
     * Creates a private notification in MySQL and schedules post-commit WebSocket delivery
     */
    @Transactional
    public void notifyUser(Long recipientUserId,
                           Long ticketId,
                           String title,
                           String message,
                           NotificationType type) {
        User recipient = userRepository.findById(recipientUserId)
                .orElseThrow(() -> new IllegalArgumentException("Recipient user not found: " + recipientUserId));

        Ticket ticket = ticketId != null ? ticketRepository.getReferenceById(ticketId) : null;
        String ticketNumber = (ticketId != null)
                ? ticketRepository.findById(ticketId).map(Ticket::getTicketNumber).orElse(null)
                : null;

        Notification saved = notificationRepository.save(Notification.builder()
                .user(recipient)
                .ticket(ticket)
                .title(title)
                .message(message)
                .type(type)
                .read(false)
                .build());

        NotificationResponse payload = toResponse(saved, ticketNumber);

        // Publish internal domain event; listener fires ONLY AFTER DB transaction commits
        eventPublisher.publishEvent(new UserNotificationCreatedEvent(recipient.getEmail(), payload));

    }

    /** Broadcasts live ticket/department updates after DB commit */
    public void publishTicketTopicUpdate(Long ticketId, Long departmentId, Object eventPayload) {
        eventPublisher.publishEvent(new TopicBroadcastEvent(ticketId, departmentId, eventPayload));
    }

    @Transactional(readOnly = true)
    public Page<NotificationResponse> getUserNotifications(Long userId, Pageable pageable) {
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId, pageable)
                .map(n -> toResponse(n, n.getTicket() != null ? n.getTicket().getTicketNumber() : null));
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(Long userId) {
        return notificationRepository.countByUserIdAndReadFalse(userId);
    }

    @Transactional
    public NotificationResponse markAsRead(Long notificationId, User currentUser) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found: " + notificationId));

        if (!notification.getUser().getId().equals(currentUser.getId())) {
            throw new AccessDeniedException("You cannot modify another user's notification");
        }

        if (!notification.isRead()) {
            notification.setRead(true);
            notification = notificationRepository.save(notification);
        }

        String ticketNumber = notification.getTicket() != null ? notification.getTicket().getTicketNumber() : null;
        return toResponse(notification, ticketNumber);
    }

    @Transactional
    public void markAllAsRead(Long userId) {
        notificationRepository.markAllAsReadByUserId(userId);
    }

    private NotificationResponse toResponse(Notification n, String ticketNumber) {
        return new NotificationResponse(
                n.getId(),
                n.getUser().getId(),
                n.getTicket() != null ? n.getTicket().getId() : null,
                ticketNumber,
                n.getTitle(),
                n.getMessage(),
                n.getType(),
                n.isRead(),
                n.getCreatedAt()
        );
    }

}