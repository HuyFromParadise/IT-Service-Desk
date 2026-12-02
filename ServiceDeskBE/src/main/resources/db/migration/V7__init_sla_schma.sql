CREATE TABLE sla_policies (
                              id BIGINT AUTO_INCREMENT PRIMARY KEY,
                              name VARCHAR(100) NOT NULL,
                              priority VARCHAR(20) NOT NULL UNIQUE,
                              first_response_minutes INT NOT NULL,
                              resolution_minutes INT NOT NULL,
                              is_active BOOLEAN NOT NULL DEFAULT TRUE,
                              created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                              updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE ticket_slas (
                             id BIGINT AUTO_INCREMENT PRIMARY KEY,
                             ticket_id BIGINT NOT NULL UNIQUE,
                             sla_policy_id BIGINT NOT NULL,
                             first_response_due_at TIMESTAMP NOT NULL,
                             resolution_due_at TIMESTAMP NOT NULL,
                             first_responded_at TIMESTAMP NULL,
                             resolved_at TIMESTAMP NULL,
                             response_breached BOOLEAN NOT NULL DEFAULT FALSE,
                             resolution_breached BOOLEAN NOT NULL DEFAULT FALSE,
                             response_warning_sent BOOLEAN NOT NULL DEFAULT FALSE,
                             resolution_warning_sent BOOLEAN NOT NULL DEFAULT FALSE,
                             response_breach_notified BOOLEAN NOT NULL DEFAULT FALSE,
                             resolution_breach_notified BOOLEAN NOT NULL DEFAULT FALSE,
                             created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                             updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                             CONSTRAINT fk_ticket_slas_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
                             CONSTRAINT fk_ticket_slas_policy FOREIGN KEY (sla_policy_id) REFERENCES sla_policies(id)
);

CREATE INDEX idx_ticket_slas_response_due ON ticket_slas(first_responded_at, response_breached, first_response_due_at);
CREATE INDEX idx_ticket_slas_resolution_due ON ticket_slas(resolved_at, resolution_breached, resolution_due_at);

-- Seed default SLA policies from Step 7.1
INSERT INTO sla_policies (name, priority, first_response_minutes, resolution_minutes, is_active) VALUES
                                                                                                     ('Low Priority SLA',      'LOW',      480,  4320, TRUE),  -- 8h / 72h
                                                                                                     ('Medium Priority SLA',   'MEDIUM',   240,  2880, TRUE),  -- 4h / 48h
                                                                                                     ('High Priority SLA',     'HIGH',     60,   1440, TRUE),  -- 1h / 24h
                                                                                                     ('Critical Priority SLA', 'CRITICAL', 15,   240,  TRUE);  -- 15m / 4h