package com.corporation.servicedeskbe.sla.entity;

import com.corporation.servicedeskbe.ticket.entity.Ticket;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;

@Entity
@Table(name = "ticket_slas")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TicketSla {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ticket_id", nullable = false, unique = true)
    private Ticket ticket;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sla_policy_id", nullable = false)
    private SlaPolicy policy;

    @Column(name = "first_response_due_at", nullable = false)
    private Instant firstResponseDueAt;

    @Column(name = "resolution_due_at", nullable = false)
    private Instant resolutionDueAt;

    @Column(name = "first_responded_at")
    private Instant firstRespondedAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @Column(name = "response_breached", nullable = false)
    @Builder.Default
    private boolean responseBreached = false;

    @Column(name = "resolution_breached", nullable = false)
    @Builder.Default
    private boolean resolutionBreached = false;

    // Idempotency flags for scheduled job notifications
    @Column(name = "response_warning_sent", nullable = false)
    @Builder.Default
    private boolean responseWarningSent = false;

    @Column(name = "resolution_warning_sent", nullable = false)
    @Builder.Default
    private boolean resolutionWarningSent = false;

    @Column(name = "response_breach_notified", nullable = false)
    @Builder.Default
    private boolean responseBreachNotified = false;

    @Column(name = "resolution_breach_notified", nullable = false)
    @Builder.Default
    private boolean resolutionBreachNotified = false;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public String getResponseStatus() {
        if (responseBreached) return "BREACHED";
        if (firstRespondedAt != null) return "MET";
        return Instant.now().isAfter(firstResponseDueAt) ? "BREACHED" : "PENDING";
    }

    public String getResolutionStatus() {
        if (resolutionBreached) return "BREACHED";
        if (resolvedAt != null) return "MET";
        return Instant.now().isAfter(resolutionDueAt) ? "BREACHED" : "IN_PROGRESS";
    }
}
