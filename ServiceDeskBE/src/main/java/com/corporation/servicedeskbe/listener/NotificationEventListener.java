package com.corporation.servicedeskbe.listener;

import com.corporation.servicedeskbe.notification.dto.TopicBroadcastEvent;
import com.corporation.servicedeskbe.notification.dto.UserNotificationCreatedEvent;
import com.corporation.servicedeskbe.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@RequiredArgsConstructor
public class NotificationEventListener {

    private final SimpMessagingTemplate messagingTemplate;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleUserNotification(UserNotificationCreatedEvent event) {
        // Sends to /user/{email}/queue/notifications -> subscribed as /user/queue/notifications
        messagingTemplate.convertAndSendToUser(
                event.recipientEmail(),
                "/queue/notifications",
                event.payload()
        );
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleTopicBroadcast(TopicBroadcastEvent event) {
        if (event.ticketId() != null) {
            messagingTemplate.convertAndSend("/topic/tickets/" + event.ticketId(), event.payload());
        }
        if (event.departmentId() != null) {
            messagingTemplate.convertAndSend("/topic/departments/" + event.departmentId(), event.payload());
        }
    }
}