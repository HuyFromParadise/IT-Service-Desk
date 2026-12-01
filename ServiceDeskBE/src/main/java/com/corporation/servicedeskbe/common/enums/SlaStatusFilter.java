package com.corporation.servicedeskbe.common.enums;

public enum SlaStatusFilter {
    ON_TRACK,
    AT_RISK,    // Due within 2 hours
    BREACHED    // Past slaDueAt and not yet resolved/closed
}
