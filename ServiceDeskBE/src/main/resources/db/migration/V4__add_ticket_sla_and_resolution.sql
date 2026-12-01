ALTER TABLE tickets
    MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'NEW',
    ADD COLUMN sla_due_at TIMESTAMP NULL AFTER closed_at,
    ADD COLUMN resolution_note TEXT NULL AFTER sla_due_at;