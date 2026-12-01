CREATE TABLE ticket_categories (
                                   id BIGINT AUTO_INCREMENT PRIMARY KEY,
                                   name VARCHAR(100) NOT NULL UNIQUE,
                                   description VARCHAR(500),
                                   default_department_id BIGINT,
                                   active BOOLEAN NOT NULL DEFAULT TRUE,
                                   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                                   CONSTRAINT fk_category_department FOREIGN KEY (default_department_id) REFERENCES departments(id)
);

CREATE TABLE tickets (
                         id BIGINT AUTO_INCREMENT PRIMARY KEY,
                         ticket_number VARCHAR(30) NOT NULL UNIQUE,
                         title VARCHAR(200) NOT NULL,
                         description TEXT NOT NULL,
                         category_id BIGINT NOT NULL,
                         priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
                         status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
                         created_by_id BIGINT NOT NULL,
                         assigned_to_id BIGINT NULL,
                         department_id BIGINT NULL,
                         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                         updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                         resolved_at TIMESTAMP NULL,
                         closed_at TIMESTAMP NULL,
                         CONSTRAINT fk_tickets_category FOREIGN KEY (category_id) REFERENCES ticket_categories(id),
                         CONSTRAINT fk_tickets_created_by FOREIGN KEY (created_by_id) REFERENCES users(id),
                         CONSTRAINT fk_tickets_assigned_to FOREIGN KEY (assigned_to_id) REFERENCES users(id),
                         CONSTRAINT fk_tickets_department FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_priority ON tickets(priority);
CREATE INDEX idx_tickets_created_by ON tickets(created_by_id);
CREATE INDEX idx_tickets_assigned_to ON tickets(assigned_to_id);
CREATE INDEX idx_tickets_department ON tickets(department_id);

CREATE TABLE ticket_history (
                                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                                ticket_id BIGINT NOT NULL,
                                changed_by_id BIGINT NOT NULL,
                                action_type VARCHAR(50) NOT NULL,
                                field_name VARCHAR(50),
                                old_value VARCHAR(255),
                                new_value VARCHAR(255),
                                note VARCHAR(500),
                                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                                CONSTRAINT fk_history_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
                                CONSTRAINT fk_history_user FOREIGN KEY (changed_by_id) REFERENCES users(id)
);

CREATE INDEX idx_ticket_history_ticket_id ON ticket_history(ticket_id);

CREATE TABLE ticket_comments (
                                 id BIGINT AUTO_INCREMENT PRIMARY KEY,
                                 ticket_id BIGINT NOT NULL,
                                 author_id BIGINT NOT NULL,
                                 content TEXT NOT NULL,
                                 is_internal BOOLEAN NOT NULL DEFAULT FALSE,
                                 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                                 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                                 CONSTRAINT fk_comments_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
                                 CONSTRAINT fk_comments_author FOREIGN KEY (author_id) REFERENCES users(id)
);

CREATE INDEX idx_ticket_comments_ticket_id ON ticket_comments(ticket_id);

CREATE TABLE ticket_attachments (
                                    id BIGINT AUTO_INCREMENT PRIMARY KEY,
                                    ticket_id BIGINT NOT NULL,
                                    uploaded_by_id BIGINT NOT NULL,
                                    file_name VARCHAR(255) NOT NULL,
                                    stored_file_name VARCHAR(255) NOT NULL UNIQUE,
                                    content_type VARCHAR(100) NOT NULL,
                                    file_size BIGINT NOT NULL,
                                    storage_path VARCHAR(500) NOT NULL,
                                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                                    CONSTRAINT fk_attachments_ticket FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
                                    CONSTRAINT fk_attachments_user FOREIGN KEY (uploaded_by_id) REFERENCES users(id)
);

CREATE INDEX idx_ticket_attachments_ticket_id ON ticket_attachments(ticket_id);

-- Seed default categories linked to Phase 3 departments
INSERT INTO ticket_categories (name, description, default_department_id) VALUES
                                                                             ('Hardware', 'Laptops, monitors, docking stations, printers, and peripherals', (SELECT id FROM departments WHERE name = 'Hardware Support')),
                                                                             ('Software', 'Application installation, licenses, OS bugs, and internal tools', (SELECT id FROM departments WHERE name = 'Software Development')),
                                                                             ('Network', 'Wi-Fi, VPN access, firewall rules, and internet connectivity', (SELECT id FROM departments WHERE name = 'Network Administration')),
                                                                             ('Access & Account', 'Password resets, MFA, permissions, and onboarding/offboarding', (SELECT id FROM departments WHERE name = 'IT Support'));