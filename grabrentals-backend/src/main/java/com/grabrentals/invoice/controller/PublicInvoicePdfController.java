package com.grabrentals.invoice.controller;

import com.grabrentals.common.exception.ResourceNotFoundException;
import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.customer.repository.BookingRepository;
import com.grabrentals.invoice.service.InvoicePdfGeneratorService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/public/bookings")
@RequiredArgsConstructor
public class PublicInvoicePdfController {

    private final BookingRepository bookingRepository;
    private final InvoicePdfGeneratorService pdfGeneratorService;

    @Value("${app.invoice.scenario2-enabled:false}")
    private boolean scenario2Enabled;

    @GetMapping(value = {"/{idOrRef}/document.pdf", "/{idOrRef}/invoice.pdf"}, produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> getDocumentPdf(
            @PathVariable String idOrRef,
            @RequestParam(required = false) Integer scenario
    ) {
        Booking booking = findBooking(idOrRef);

        int maxAllowed;
        if (booking.getStatus() == BookingStatus.COMPLETED) {
            maxAllowed = 3;
        } else {
            // Scenario 1 (Estimate) and Scenario 2 (Confirmation & Duty Slip) when enabled.
            // Scenario 3 (Final Tax Invoice with closing telemetry) requires trip completion.
            maxAllowed = scenario2Enabled ? 2 : 1;
        }

        int resolvedScenario;
        if (scenario != null && scenario >= 1 && scenario <= 3) {
            resolvedScenario = Math.min(scenario, maxAllowed);
            if (!scenario2Enabled && resolvedScenario == 2) {
                resolvedScenario = 1;
            }
        } else {
            resolvedScenario = maxAllowed;
        }

        byte[] pdfBytes = pdfGeneratorService.generatePdf(booking, resolvedScenario);

        String bRef = booking.getBookingReference() != null ? booking.getBookingReference() : "booking";
        String typeLabel = switch (resolvedScenario) {
            case 1, 2 -> "Travel_Itinerary";
            case 3 -> "Invoice";
            default -> "Document";
        };
        String filename = "GrabRentals_" + typeLabel + "_" + bRef + ".pdf";

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filename + "\"")
                .header(HttpHeaders.CACHE_CONTROL, "no-cache, no-store, must-revalidate")
                .body(pdfBytes);
    }

    private Booking findBooking(String idOrRef) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef).orElse(null);
        }

        if (booking == null) {
            throw new ResourceNotFoundException("Booking not found: " + idOrRef);
        }
        return booking;
    }
}

