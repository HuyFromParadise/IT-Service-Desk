package com.corporation.servicedeskbe.audit.service;

import com.corporation.servicedeskbe.audit.dto.AuditLogResponse;
import com.corporation.servicedeskbe.audit.entity.AuditLog;
import com.corporation.servicedeskbe.audit.repository.AuditLogRepository;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Service
@RequiredArgsConstructor
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;

    @Transactional(propagation = Propagation.REQUIRED)
    public void log(Long userId,
                    String action,
                    String entityType,
                    Long entityId,
                    String oldValue,
                    String newValue) {
        AuditLog entry = AuditLog.builder()
                .userId(userId)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .oldValue(oldValue)
                .newValue(newValue)
                .ipAddress(resolveClientIp())
                .build();

        auditLogRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public Page<AuditLogResponse> getAuditLogs(String entityType, Long entityId, Long userId, Pageable pageable) {
        Page<AuditLog> page;
        if (entityType != null && entityId != null) {
            page = auditLogRepository.findByEntityTypeAndEntityIdOrderByCreatedAtDesc(entityType, entityId, pageable);
        } else if (userId != null) {
            page = auditLogRepository.findByUserIdOrderByCreatedAtDesc(userId, pageable);
        } else {
            page = auditLogRepository.findAllByOrderByCreatedAtDesc(pageable);
        }
        return page.map(a -> new AuditLogResponse(
                a.getId(),
                a.getUserId(),
                a.getAction(),
                a.getEntityType(),
                a.getEntityId(),
                a.getOldValue(),
                a.getNewValue(),
                a.getIpAddress(),
                a.getCreatedAt()
        ));
    }

    private String resolveClientIp() {
        ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (attrs == null) {
            return "SYSTEM";
        }
        HttpServletRequest request = attrs.getRequest();
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
