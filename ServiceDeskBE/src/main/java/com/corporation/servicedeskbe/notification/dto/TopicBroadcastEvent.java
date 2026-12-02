package com.corporation.servicedeskbe.notification.dto;

public record TopicBroadcastEvent(Long ticketId, Long departmentId, Object payload) {}