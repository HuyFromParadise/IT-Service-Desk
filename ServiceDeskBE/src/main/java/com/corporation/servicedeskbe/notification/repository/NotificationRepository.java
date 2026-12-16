package com.corporation.servicedeskbe.notification.repository;

import com.corporation.servicedeskbe.common.enums.NotificationType;
import com.corporation.servicedeskbe.notification.entity.Notification;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface NotificationRepository extends JpaRepository<Notification, Long> {
    Page<Notification> findByUserIdOrderByCreatedAtDesc(Long userId,
                                                        Pageable pageable);
    long countByUserIdAndReadFalse(Long userId);
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Notification n SET n.read = true WHERE n.user.id = :userId AND n.read = false")
    void markAllAsReadByUserId(@Param("userId") Long userId);

    boolean existsByTicketIdAndType(Long ticketId, NotificationType type);
}
