ALTER TABLE ticket_comments
    ADD COLUMN deleted BOOLEAN NOT NULL DEFAULT FALSE AFTER is_internal,
    ADD COLUMN deleted_at TIMESTAMP NULL AFTER deleted;