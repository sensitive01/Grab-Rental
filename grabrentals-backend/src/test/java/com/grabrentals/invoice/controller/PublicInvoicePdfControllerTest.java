package com.grabrentals.invoice.controller;

import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.customer.repository.BookingRepository;
import com.grabrentals.invoice.service.InvoicePdfGeneratorService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

class PublicInvoicePdfControllerTest {

    private Map<String, Booking> bookingsByRef;
    private List<Integer> generatedScenarios;
    private PublicInvoicePdfController controller;

    @BeforeEach
    void setUp() {
        bookingsByRef = new HashMap<>();
        generatedScenarios = new ArrayList<>();

        BookingRepository bookingRepository = (BookingRepository) Proxy.newProxyInstance(
                BookingRepository.class.getClassLoader(),
                new Class<?>[]{BookingRepository.class},
                (proxy, method, args) -> {
                    if ("findByBookingReference".equals(method.getName()) && args != null && args.length == 1) {
                        return Optional.ofNullable(bookingsByRef.get(String.valueOf(args[0])));
                    }
                    return Optional.empty();
                }
        );

        InvoicePdfGeneratorService pdfGeneratorService = new InvoicePdfGeneratorService() {
            @Override
            public byte[] generatePdf(Booking booking, int scenario) {
                generatedScenarios.add(scenario);
                return new byte[]{(byte) scenario};
            }
        };

        controller = new PublicInvoicePdfController(bookingRepository, pdfGeneratorService);
    }

    @Test
    void testScenario2FallsBackToScenario1WhenDisabled() {
        ReflectionTestUtils.setField(controller, "scenario2Enabled", false);
        Booking confirmed = Booking.builder()
                .bookingReference("GR-2026-S2OFF")
                .status(BookingStatus.CONFIRMED)
                .build();
        bookingsByRef.put("GR-2026-S2OFF", confirmed);

        ResponseEntity<byte[]> explicitS2 = controller.getDocumentPdf("GR-2026-S2OFF", 2);
        assertArrayEquals(new byte[]{1}, explicitS2.getBody());

        ResponseEntity<byte[]> defaultS2 = controller.getDocumentPdf("GR-2026-S2OFF", null);
        assertArrayEquals(new byte[]{1}, defaultS2.getBody());

        assertEquals(List.of(1, 1), generatedScenarios);
    }

    @Test
    void testCompletedBookingServesScenario3AndFallsBackExplicitScenario2WhenDisabled() {
        ReflectionTestUtils.setField(controller, "scenario2Enabled", false);
        Booking completed = Booking.builder()
                .bookingReference("GR-2026-DONE")
                .status(BookingStatus.COMPLETED)
                .build();
        bookingsByRef.put("GR-2026-DONE", completed);

        assertArrayEquals(new byte[]{3}, controller.getDocumentPdf("GR-2026-DONE", null).getBody());
        assertArrayEquals(new byte[]{3}, controller.getDocumentPdf("GR-2026-DONE", 3).getBody());
        assertArrayEquals(new byte[]{1}, controller.getDocumentPdf("GR-2026-DONE", 2).getBody());

        assertEquals(List.of(3, 3, 1), generatedScenarios);
    }

    @Test
    void testScenario2WorksWhenEnabled() {
        ReflectionTestUtils.setField(controller, "scenario2Enabled", true);
        Booking confirmed = Booking.builder()
                .bookingReference("GR-2026-S2ON")
                .status(BookingStatus.CONFIRMED)
                .build();
        bookingsByRef.put("GR-2026-S2ON", confirmed);

        assertArrayEquals(new byte[]{2}, controller.getDocumentPdf("GR-2026-S2ON", 2).getBody());
        assertArrayEquals(new byte[]{2}, controller.getDocumentPdf("GR-2026-S2ON", null).getBody());

        assertEquals(List.of(2, 2), generatedScenarios);
    }
}
