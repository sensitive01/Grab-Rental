package com.grabrentals.customer.service;

import com.grabrentals.customer.dto.BookingResponse;
import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.customer.repository.BookingRepository;
import com.grabrentals.notification.service.SmsNotificationService;
import com.grabrentals.user.entity.Role;
import com.grabrentals.user.entity.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class CustomerBookingBillingOtpTest {

    @Test
    @DisplayName("fromEntityForVendor hides billingOtp and devBillingOtp by default")
    void testFromEntityForVendorMasksBillingOtp() {
        Booking booking = Booking.builder()
                .id(UUID.randomUUID())
                .bookingReference("GR-2026-DEVOTP")
                .passengerName("Bharath")
                .passengerPhone("9345004690")
                .totalFare(new BigDecimal("3500.00"))
                .vendorPayout(new BigDecimal("2800.00"))
                .status(BookingStatus.IN_TRANSIT)
                .billingOtp("482910")
                .build();

        BookingResponse vendorResp = BookingResponse.fromEntityForVendor(booking);
        assertNotNull(vendorResp);
        assertNull(vendorResp.getBillingOtp());
        assertNull(vendorResp.getDevBillingOtp());
    }

    @Test
    @DisplayName("sendBillingOtp exposes devBillingOtp only when exposeDevOtp is true")
    void testSendBillingOtpRespectsExposeDevOtp() {
        User vendorUser = User.builder()
                .id(UUID.randomUUID())
                .name("Test Vendor")
                .role(Role.VENDOR)
                .build();

        Booking booking = Booking.builder()
                .id(UUID.randomUUID())
                .bookingReference("GR-2026-6JXX2")
                .vendor(vendorUser)
                .passengerName("Guest")
                .passengerPhone("9345004690")
                .totalFare(new BigDecimal("3616.00"))
                .vendorPayout(new BigDecimal("2900.00"))
                .status(BookingStatus.IN_TRANSIT)
                .build();

        BookingRepository bookingRepo = (BookingRepository) Proxy.newProxyInstance(
                BookingRepository.class.getClassLoader(),
                new Class<?>[]{BookingRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByBookingReference" -> Optional.of(booking);
                    case "findById" -> Optional.of(booking);
                    case "save" -> args[0];
                    default -> null;
                }
        );

        SmsNotificationService smsService = new SmsNotificationService();
        ReflectionTestUtils.setField(smsService, "enabled", false);

        CustomerBookingService service = new CustomerBookingService(
                bookingRepo,
                null,
                null,
                null,
                null,
                null,
                null,
                smsService,
                null,
                null,
                null,
                null,
                null,
                null
        );

        ReflectionTestUtils.setField(service, "exposeDevOtp", false);
        BookingResponse hiddenResponse = service.sendBillingOtp("GR-2026-6JXX2", 25100.0, vendorUser);
        assertNull(hiddenResponse.getBillingOtp());
        assertNull(hiddenResponse.getDevBillingOtp());
        assertNotNull(booking.getBillingOtp());
        assertEquals(6, booking.getBillingOtp().length());

        ReflectionTestUtils.setField(service, "exposeDevOtp", true);
        BookingResponse devResponse = service.sendBillingOtp("GR-2026-6JXX2", 25100.0, vendorUser);
        assertNull(devResponse.getBillingOtp());
        assertEquals(booking.getBillingOtp(), devResponse.getDevBillingOtp());
        assertEquals(6, devResponse.getDevBillingOtp().length());
    }
}
