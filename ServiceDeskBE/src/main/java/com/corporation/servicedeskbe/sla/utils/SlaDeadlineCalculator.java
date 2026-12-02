package com.corporation.servicedeskbe.sla.utils;

import org.springframework.stereotype.Component;

import java.time.*;
import java.util.Set;

@Component
public class SlaDeadlineCalculator {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalTime WORK_START = LocalTime.of(8, 30);
    private static final LocalTime WORK_END = LocalTime.of(17, 30);

    // Configurable public holidays (can also be loaded from DB/application.yml)
    private static final Set<LocalDate> HOLIDAYS = Set.of(
            LocalDate.of(2026, 1, 1),
            LocalDate.of(2026, 4, 30),
            LocalDate.of(2026, 5, 1),
            LocalDate.of(2026, 9, 2)
    );

    public Instant calculateDeadline(Instant start, int minutesToAdd, boolean respectBusinessHours) {
        if (!respectBusinessHours) {
            return start.plus(Duration.ofMinutes(minutesToAdd));
        }

        ZonedDateTime cursor = normalizeToBusinessHours(start.atZone(BUSINESS_ZONE));
        long remainingMinutes = minutesToAdd;

        while (remainingMinutes > 0) {
            ZonedDateTime endOfWorkDay = cursor.toLocalDate().atTime(WORK_END).atZone(BUSINESS_ZONE);
            long minutesLeftToday = Duration.between(cursor, endOfWorkDay).toMinutes();

            if (remainingMinutes <= minutesLeftToday) {
                cursor = cursor.plusMinutes(remainingMinutes);
                remainingMinutes = 0;
            } else {
                remainingMinutes -= minutesLeftToday;
                cursor = nextWorkingDayStart(cursor.toLocalDate().plusDays(1));
            }
        }

        return cursor.toInstant();
    }

    private ZonedDateTime normalizeToBusinessHours(ZonedDateTime dt) {
        if (!isWorkingDay(dt.toLocalDate())) {
            return nextWorkingDayStart(dt.toLocalDate().plusDays(1));
        }
        LocalTime time = dt.toLocalTime();
        if (time.isBefore(WORK_START)) {
            return dt.toLocalDate().atTime(WORK_START).atZone(BUSINESS_ZONE);
        }
        if (!time.isBefore(WORK_END)) {
            return nextWorkingDayStart(dt.toLocalDate().plusDays(1));
        }
        return dt;
    }

    private ZonedDateTime nextWorkingDayStart(LocalDate date) {
        LocalDate cursor = date;
        while (!isWorkingDay(cursor)) {
            cursor = cursor.plusDays(1);
        }
        return cursor.atTime(WORK_START).atZone(BUSINESS_ZONE);
    }

    private boolean isWorkingDay(LocalDate date) {
        DayOfWeek day = date.getDayOfWeek();
        return day != DayOfWeek.SATURDAY
                && day != DayOfWeek.SUNDAY
                && !HOLIDAYS.contains(date);
    }
}
