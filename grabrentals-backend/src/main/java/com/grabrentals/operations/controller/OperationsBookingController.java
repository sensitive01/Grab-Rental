package com.grabrentals.operations.controller;

import com.grabrentals.common.exception.UserNotFoundException;
import com.grabrentals.common.response.ApiResponse;
import com.grabrentals.customer.dto.BookingAssignRequest;
import com.grabrentals.customer.dto.BookingCreateRequest;
import com.grabrentals.customer.dto.BookingResponse;
import com.grabrentals.customer.dto.BookingStatusUpdateRequest;
import com.grabrentals.customer.dto.TripClosingRequest;
import com.grabrentals.customer.dto.StartOtpRequest;
import com.grabrentals.customer.dto.VerifyOtpRequest;
import com.grabrentals.customer.dto.BillingOtpRequest;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.customer.service.CustomerBookingService;
import com.grabrentals.vendor.dto.DriverResponse;
import com.grabrentals.vendor.dto.VehicleResponse;
import com.grabrentals.vendor.entity.DriverStatus;
import com.grabrentals.vendor.entity.VehicleStatus;
import com.grabrentals.vendor.repository.DriverRepository;
import com.grabrentals.vendor.repository.VehicleRepository;
import com.grabrentals.security.CustomUserDetails;
import com.grabrentals.user.entity.User;
import com.grabrentals.user.repository.UserRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@RestController
@RequestMapping("/api/operations")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('OPERATIONS', 'ADMIN')")
public class OperationsBookingController {

    private final CustomerBookingService bookingService;
    private final VehicleRepository vehicleRepository;
    private final DriverRepository driverRepository;
    private final UserRepository userRepository;

    @PostMapping("/bookings")
    public ResponseEntity<ApiResponse<BookingResponse>> createBooking(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody BookingCreateRequest request
    ) {
        User operator = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings - Operator '{}' creating manual booking for passenger: {} ({})",
                operator.getEmail(), request.getPassengerName(), request.getPassengerPhone());
        BookingResponse response = bookingService.createBookingByOperator(request, operator);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Booking created successfully by operations", response));
    }

    @GetMapping("/bookings")
    public ResponseEntity<ApiResponse<List<BookingResponse>>> getBookings(
            @RequestParam(required = false) BookingStatus status
    ) {
        log.info("[HTTP API] GET /api/operations/bookings - filtering by status: {}", status);
        List<BookingResponse> list = bookingService.getOperationsBookings(status);
        return ResponseEntity.ok(ApiResponse.success("Operations bookings retrieved successfully", list));
    }

    @GetMapping("/bookings/{idOrRef}")
    public ResponseEntity<ApiResponse<BookingResponse>> getBookingById(
            @PathVariable String idOrRef
    ) {
        BookingResponse response = bookingService.getBookingDetails(idOrRef);
        return ResponseEntity.ok(ApiResponse.success("Booking details retrieved successfully", response));
    }

    @PostMapping("/bookings/{idOrRef}/assign")
    public ResponseEntity<ApiResponse<BookingResponse>> assignVehicleAndDriver(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @Valid @RequestBody BookingAssignRequest request
    ) {
        User operationsUser = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/assign - Vehicle: {}, Driver: {} by {}",
                idOrRef, request.getVehicleId(), request.getDriverId(), operationsUser.getEmail());

        BookingResponse response = bookingService.assignVehicleAndDriver(idOrRef, request, operationsUser);
        return ResponseEntity.ok(ApiResponse.success("Vehicle and driver appointed successfully. Booking routed to vendor for acceptance.", response));
    }

    @GetMapping("/bookings/{idOrRef}/acceptances")
    public ResponseEntity<ApiResponse<List<BookingResponse.VendorAcceptanceItem>>> getBookingAcceptances(
            @PathVariable String idOrRef
    ) {
        List<BookingResponse.VendorAcceptanceItem> list = bookingService.getBookingAcceptances(idOrRef);
        return ResponseEntity.ok(ApiResponse.success("Vendor acceptances retrieved successfully", list));
    }

    @PostMapping("/bookings/{idOrRef}/assign-accepted-vendor")
    public ResponseEntity<ApiResponse<BookingResponse>> assignAcceptedVendor(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @Valid @RequestBody BookingAssignRequest request
    ) {
        User operationsUser = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/assign-accepted-vendor - Vendor: {}, Vehicle: {}, Driver: {} by {}",
                idOrRef, request.getVendorId(), request.getVehicleId(), request.getDriverId(), operationsUser.getEmail());

        BookingResponse response = bookingService.assignAcceptedVendor(idOrRef, request, operationsUser);
        return ResponseEntity.ok(ApiResponse.success("Accepted vendor and vehicle assigned successfully.", response));
    }

    @PatchMapping("/bookings/{idOrRef}/vendor-payout")
    public ResponseEntity<ApiResponse<BookingResponse>> updateVendorPayout(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @RequestBody java.util.Map<String, Object> body
    ) {
        User operationsUser = getUser(userDetails);
        java.math.BigDecimal payout = null;
        if (body != null && body.get("vendorPayout") != null) {
            payout = new java.math.BigDecimal(body.get("vendorPayout").toString());
        }
        BookingResponse response = bookingService.updateVendorPayout(idOrRef, payout, operationsUser);
        return ResponseEntity.ok(ApiResponse.success("Vendor payout updated successfully.", response));
    }

    @PatchMapping("/bookings/{idOrRef}/status")
    public ResponseEntity<ApiResponse<BookingResponse>> updateBookingStatus(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @Valid @RequestBody BookingStatusUpdateRequest request
    ) {
        User operationsUser = getUser(userDetails);
        log.info("[HTTP API] PATCH /api/operations/bookings/{}/status to {} by {}",
                idOrRef, request.getStatus(), operationsUser.getEmail());

        BookingResponse response = bookingService.updateTripStatus(idOrRef, request, operationsUser);
        return ResponseEntity.ok(ApiResponse.success("Trip status updated successfully to " + request.getStatus(), response));
    }

    @PostMapping("/bookings/{idOrRef}/send-start-otp")
    public ResponseEntity<ApiResponse<BookingResponse>> sendStartOtp(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @RequestBody(required = false) StartOtpRequest request
    ) {
        User operator = getUser(userDetails);
        Double startKm = request != null ? request.getStartKm() : null;
        log.info("[HTTP API] POST /api/operations/bookings/{}/send-start-otp by operator '{}', startKm={}", idOrRef, operator.getEmail(), startKm);
        BookingResponse response = bookingService.sendStartRideOtp(idOrRef, startKm, operator);
        return ResponseEntity.ok(ApiResponse.success("Trip Start OTP dispatched to customer via SMS", response));
    }

    @PostMapping("/bookings/{idOrRef}/verify-start-otp")
    public ResponseEntity<ApiResponse<BookingResponse>> verifyStartOtp(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @Valid @RequestBody VerifyOtpRequest request
    ) {
        User operator = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/verify-start-otp by operator '{}'", idOrRef, operator.getEmail());
        BookingResponse response = bookingService.verifyStartRideOtp(
                idOrRef, 
                request.getOtp(), 
                request.getStartKm(), 
                request.getStartOdometerProofUrl(), 
                operator
        );
        return ResponseEntity.ok(ApiResponse.success("Trip Start OTP verified successfully. Ride commenced.", response));
    }

    @PostMapping("/bookings/{idOrRef}/send-billing-otp")
    public ResponseEntity<ApiResponse<BookingResponse>> sendBillingOtp(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @RequestBody(required = false) BillingOtpRequest request
    ) {
        User operator = getUser(userDetails);
        Double endKm = request != null ? request.getEndKm() : null;
        log.info("[HTTP API] POST /api/operations/bookings/{}/send-billing-otp by operator '{}', endKm={}", idOrRef, operator.getEmail(), endKm);
        BookingResponse response = bookingService.sendBillingOtp(idOrRef, endKm, operator);
        return ResponseEntity.ok(ApiResponse.success("Billing OTP dispatched to customer via SMS", response));
    }

    @PostMapping("/bookings/{idOrRef}/verify-billing-otp")
    public ResponseEntity<ApiResponse<BookingResponse>> verifyBillingOtp(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @Valid @RequestBody VerifyOtpRequest request
    ) {
        User operator = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/verify-billing-otp by operator '{}'", idOrRef, operator.getEmail());
        BookingResponse response = bookingService.verifyBillingOtp(idOrRef, request.getOtp(), operator);
        return ResponseEntity.ok(ApiResponse.success("Billing OTP verified successfully", response));
    }

    @PostMapping("/bookings/{idOrRef}/complete-trip")
    public ResponseEntity<ApiResponse<BookingResponse>> completeTrip(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable String idOrRef,
            @Valid @RequestBody TripClosingRequest request
    ) {
        User operator = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/complete-trip by operator '{}'", idOrRef, operator.getEmail());
        BookingResponse response = bookingService.vendorCompleteTrip(idOrRef, request, operator);
        return ResponseEntity.ok(ApiResponse.success("Trip finalized and completed successfully. GST invoice generated.", response));
    }

    @PostMapping("/bookings/{idOrRef}/verify-payment")
    public ResponseEntity<ApiResponse<BookingResponse>> verifyPayment(
            @PathVariable String idOrRef,
            @Valid @RequestBody com.grabrentals.customer.dto.PaymentVerificationRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        User operator = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/verify-payment - action: {} by {}",
                idOrRef, request.getAction(), operator.getEmail());
        BookingResponse response = bookingService.verifyPayment(idOrRef, request, operator);
        return ResponseEntity.ok(ApiResponse.success(
                "Payment " + ("APPROVE".equalsIgnoreCase(request.getAction()) ? "verified and approved" : "rejected") + " successfully",
                response
        ));
    }

    @GetMapping("/vehicles")
    public ResponseEntity<ApiResponse<List<VehicleResponse>>> getAllVehicles() {
        List<VehicleResponse> vehicles = vehicleRepository.findAll()
                .stream()
                .map(VehicleResponse::fromEntity)
                .collect(Collectors.toList());
        return ResponseEntity.ok(ApiResponse.success("All vehicles retrieved", vehicles));
    }

    @GetMapping("/vehicles/available")
    public ResponseEntity<ApiResponse<List<VehicleResponse>>> getAvailableVehicles() {
        List<VehicleResponse> vehicles = vehicleRepository.findByStatus(VehicleStatus.AVAILABLE)
                .stream()
                .map(VehicleResponse::fromEntity)
                .collect(Collectors.toList());
        return ResponseEntity.ok(ApiResponse.success("Available vehicles retrieved", vehicles));
    }

    @GetMapping("/drivers")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<DriverResponse>>> getAllDrivers() {
        List<DriverResponse> drivers = driverRepository.findAll()
                .stream()
                .map(DriverResponse::fromEntity)
                .collect(Collectors.toList());
        return ResponseEntity.ok(ApiResponse.success("All drivers retrieved", drivers));
    }

    @GetMapping("/drivers/available")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<DriverResponse>>> getAvailableDrivers() {
        List<DriverResponse> drivers = driverRepository.findByStatus(DriverStatus.AVAILABLE)
                .stream()
                .map(DriverResponse::fromEntity)
                .collect(Collectors.toList());
        return ResponseEntity.ok(ApiResponse.success("Available drivers retrieved", drivers));
    }


    @PostMapping("/bookings/{idOrRef}/send-scenario-invoice")
    public ResponseEntity<ApiResponse<String>> sendScenarioInvoice(
            @PathVariable String idOrRef,
            @RequestParam(defaultValue = "1") int scenario,
            @RequestParam(required = false) String customPhone,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        User operator = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/send-scenario-invoice (scenario={}) by {}", idOrRef, scenario, operator.getEmail());
        String result = bookingService.sendScenarioWhatsAppInvoice(idOrRef, scenario, customPhone);
        return ResponseEntity.ok(ApiResponse.success(result, result));
    }

    @PostMapping("/bookings/{idOrRef}/send-booking-bill")
    public ResponseEntity<ApiResponse<String>> sendBookingBill(
            @PathVariable String idOrRef,
            @RequestParam(required = false) String customPhone,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        User operator = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/send-booking-bill by {}", idOrRef, operator.getEmail());
        String result = bookingService.sendWhatsAppBookingBill(idOrRef, customPhone);
        return ResponseEntity.ok(ApiResponse.success(result, result));
    }

    @PostMapping("/bookings/{idOrRef}/send-whatsapp-invoice")
    public ResponseEntity<ApiResponse<String>> sendWhatsAppInvoice(
            @PathVariable String idOrRef,
            @RequestParam(required = false) String customPhone,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        User operator = getUser(userDetails);
        log.info("[HTTP API] POST /api/operations/bookings/{}/send-whatsapp-invoice by {}", idOrRef, operator.getEmail());
        String result = bookingService.sendWhatsAppInvoice(idOrRef, customPhone);
        return ResponseEntity.ok(ApiResponse.success(result, result));
    }

    private User getUser(CustomUserDetails userDetails) {
        return userRepository.findById(userDetails.getId())
                .orElseThrow(() -> new UserNotFoundException("User not found: " + userDetails.getId()));
    }
}
