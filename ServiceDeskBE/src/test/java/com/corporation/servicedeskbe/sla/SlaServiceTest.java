package com.corporation.servicedeskbe.sla;

import com.corporation.servicedeskbe.common.enums.TicketPriority;
import com.corporation.servicedeskbe.sla.entity.SlaPolicy;
import com.corporation.servicedeskbe.sla.entity.TicketSla;
import com.corporation.servicedeskbe.sla.repository.SlaPolicyRepository;
import com.corporation.servicedeskbe.sla.repository.TicketSlaRepository;
import com.corporation.servicedeskbe.sla.service.SlaService;
import com.corporation.servicedeskbe.sla.utils.SlaDeadlineCalculator;
import com.corporation.servicedeskbe.ticket.entity.Ticket;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.ZoneId;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SlaServiceTest {

    @Mock private SlaPolicyRepository slaPolicyRepository;
    @Mock private TicketSlaRepository ticketSlaRepository;

    private final SlaDeadlineCalculator calculator = new SlaDeadlineCalculator();
    private SlaService slaService;

    @BeforeEach
    void setUp() {
        slaService = new SlaService(slaPolicyRepository, ticketSlaRepository, calculator);
    }

    @Test
    void shouldCalculateResponseDeadlineForCritical24x7() {
        Instant created = Instant.parse("2026-12-05T14:00:00Z"); // Saturday (weekend)
        SlaPolicy criticalPolicy = SlaPolicy.builder()
                .id(4L).name("Critical").priority(TicketPriority.CRITICAL)
                .firstResponseMinutes(15).resolutionMinutes(240).active(true).build();
        Ticket ticket = Ticket.builder()
                .id(1L).priority(TicketPriority.CRITICAL).createdAt(created).build();

        when(slaPolicyRepository.findByPriorityAndActiveTrue(TicketPriority.CRITICAL))
                .thenReturn(Optional.of(criticalPolicy));
        when(ticketSlaRepository.save(any(TicketSla.class))).thenAnswer(inv -> inv.getArgument(0));

        TicketSla sla = slaService.initializeTicketSla(ticket);

        assertEquals(created.plus(Duration.ofMinutes(15)), sla.getFirstResponseDueAt());
        assertEquals(created.plus(Duration.ofMinutes(240)), sla.getResolutionDueAt());
        assertEquals(sla.getResolutionDueAt(), ticket.getSlaDueAt());
    }

    @Test
    void shouldCalculateResolutionDeadlineRespectingBusinessHours() {
        // Monday 2026-12-07 16:30 ICT -> 1 hour left on Monday, remaining 1 hour rolls to Tuesday 09:30 ICT
        ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
        Instant start = ZonedDateTime.of(2026, 12, 7, 16, 30, 0, 0, zone).toInstant();
        Instant expected = ZonedDateTime.of(2026, 12, 8, 9, 30, 0, 0, zone).toInstant();

        Instant actual = calculator.calculateDeadline(start, 120, true);
        assertEquals(expected, actual);
    }

    @Test
    void shouldDetectResponseBreach() {
        Instant due = Instant.parse("2026-12-02T10:00:00Z");
        Instant lateResponse = Instant.parse("2026-12-02T10:30:00Z");

        TicketSla sla = TicketSla.builder()
                .id(1L)
                .firstResponseDueAt(due)
                .resolutionDueAt(due.plus(Duration.ofHours(4)))
                .build();
        when(ticketSlaRepository.findByTicketId(50L)).thenReturn(Optional.of(sla));

        slaService.recordFirstResponse(50L, lateResponse);

        assertEquals(lateResponse, sla.getFirstRespondedAt());
        assertTrue(sla.isResponseBreached());
        assertEquals("BREACHED", sla.getResponseStatus());
    }

    @Test
    void shouldDetectResolutionBreach() {
        Instant resDue = Instant.parse("2026-12-02T12:00:00Z");
        Instant lateResolve = Instant.parse("2026-12-02T13:05:00Z");

        TicketSla sla = TicketSla.builder()
                .id(1L)
                .firstResponseDueAt(resDue.minus(Duration.ofHours(2)))
                .resolutionDueAt(resDue)
                .build();
        when(ticketSlaRepository.findByTicketId(50L)).thenReturn(Optional.of(sla));

        slaService.recordResolution(50L, lateResolve);

        assertEquals(lateResolve, sla.getResolvedAt());
        assertTrue(sla.isResolutionBreached());
        assertEquals("BREACHED", sla.getResolutionStatus());
    }
}
