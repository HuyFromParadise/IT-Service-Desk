package com.corporation.servicedeskbe.common.enums;

public enum TicketStatus {
    OPEN,           // Newly created, awaiting triage/assignment
    IN_PROGRESS,    // Assigned agent is actively working on it
    PENDING_USER,   // Waiting for information/confirmation from requester
    RESOLVED,       // Fix applied; awaiting employee confirmation or auto-close
    CLOSED,         // Finalized and archived
    CANCELLED       // Withdrawn or duplicate ticket
}
