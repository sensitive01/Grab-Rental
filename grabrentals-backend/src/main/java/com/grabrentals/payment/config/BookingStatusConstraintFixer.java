package com.grabrentals.payment.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@Order(1)
@RequiredArgsConstructor
public class BookingStatusConstraintFixer implements CommandLineRunner {

    private final JdbcTemplate jdbcTemplate;

    @Override
    public void run(String... args) {
        try {
            jdbcTemplate.execute("ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check");
            jdbcTemplate.execute(
                "ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK (status IN (" +
                "'PENDING_PAYMENT','PENDING_PAYMENT_VERIFICATION','PENDING_ALLOCATION'," +
                "'ASSIGNED_TO_VENDOR','CONFIRMED','REASSIGN_REQUIRED'," +
                "'ON_THE_WAY','IN_TRANSIT','COMPLETED','CANCELLED','EXPIRED'))"
            );
            log.info("Verified bookings_status_check constraint includes PENDING_PAYMENT and EXPIRED.");
        } catch (Exception ex) {
            log.warn("Could not update bookings_status_check constraint on startup: {}", ex.getMessage());
        }
    }
}
