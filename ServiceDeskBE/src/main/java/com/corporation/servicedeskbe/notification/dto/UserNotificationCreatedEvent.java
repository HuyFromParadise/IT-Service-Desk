package com.corporation.servicedeskbe.notification.dto;

public record UserNotificationCreatedEvent(String recipientEmail, NotificationResponse payload) {}
