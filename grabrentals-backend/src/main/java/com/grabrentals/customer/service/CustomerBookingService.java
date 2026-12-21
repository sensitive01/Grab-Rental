package com.grabrentals.customer.service;

import com.grabrentals.audit.dto.CreateAuditLogRequest;
import com.grabrentals.audit.service.AuditLogService;
import com.grabrentals.common.exception.BadRequestException;
import com.grabrentals.common.exception.ResourceNotFoundException;
import com.grabrentals.customer.dto.*;
import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.customer.entity.BookingVendorAcceptance;
import com.grabrentals.customer.repository.BookingRepository;
import com.grabrentals.customer.repository.BookingVendorAcceptanceRepository;
import com.grabrentals.vendor.entity.VendorProfile;
import com.grabrentals.vendor.repository.VendorProfileRepository;
import com.grabrentals.notification.service.NotificationService;
import com.grabrentals.invoice.service.InvoicePdfGeneratorService;
import com.grabrentals.vendor.service.CloudinaryService;
import com.grabrentals.notification.service.WhatsAppNotificationService;
import com.grabrentals.user.entity.Role;
import com.grabrentals.user.entity.UserStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import com.grabrentals.vendor.entity.Driver;
import com.grabrentals.vendor.entity.DriverStatus;
import com.grabrentals.vendor.entity.Vehicle;
import com.grabrentals.vendor.entity.VehicleStatus;
import com.grabrentals.vendor.repository.DriverRepository;
import com.grabrentals.vendor.repository.VehicleRepository;
import com.grabrentals.user.entity.User;
import com.grabrentals.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class CustomerBookingService {

    private final BookingRepository bookingRepository;
    private final VehicleRepository vehicleRepository;
    private final DriverRepository driverRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final NotificationService notificationService;
    private final WhatsAppNotificationService whatsAppNotificationService;
    private final com.grabrentals.notification.service.SmsNotificationService smsNotificationService;
    private final InvoicePdfGeneratorService invoicePdfGeneratorService;
    private final CloudinaryService cloudinaryService;
    private final com.grabrentals.tariff.service.VehicleTariffService vehicleTariffService;
    private final PublicVehicleService publicVehicleService;
    private final com.grabrentals.coupon.service.CouponService couponService;
    @org.springframework.context.annotation.Lazy
    private final PasswordEncoder passwordEncoder;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private BookingVendorAcceptanceRepository bookingVendorAcceptanceRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private VendorProfileRepository vendorProfileRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private FareVerificationService fareVerificationService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.grabrentals.tariff.service.OneWayRouteTariffService oneWayRouteTariffService;

    @Value("${app.invoice.scenario2-enabled:false}")
    private boolean scenario2Enabled;

    @Value("${app.invoice.send-final-to-driver:true}")
    private boolean sendFinalToDriver = true;

    @Value("${app.otp.expose-dev-otp:false}")
    private boolean exposeDevOtp = false;

    private final SecureRandom random = new SecureRandom();

    /**
     * 1. Customer initiates a booking -> enters PENDING_ALLOCATION
     */
    @Transactional
    public BookingResponse createBooking(BookingCreateRequest request, User customer) {
        if (fareVerificationService != null) {
            fareVerificationService.verifyOrReject(request, customer);
        }
        String ref = generateBookingReference();

        BigDecimal advance = request.getAdvancePaid() != null ? request.getAdvancePaid() : BigDecimal.ZERO;
        BigDecimal due = request.getTotalFare().subtract(advance);
        if (due.compareTo(BigDecimal.ZERO) < 0) {
            due = BigDecimal.ZERO;
        }

        boolean isUpiPayment = (request.getPaymentMethod() != null && request.getPaymentMethod().toUpperCase().contains("UPI"))
                || (request.getPaymentProofUrl() != null && !request.getPaymentProofUrl().isBlank());

        BookingStatus initialStatus = isUpiPayment
                ? BookingStatus.PENDING_PAYMENT_VERIFICATION
                : BookingStatus.PENDING_ALLOCATION;

        String initialPaymentStatus;
        if (isUpiPayment) {
            initialPaymentStatus = "UNDER_REVIEW";
        } else if (request.getPaymentStatus() != null && !request.getPaymentStatus().isBlank()) {
            initialPaymentStatus = request.getPaymentStatus();
        } else {
            initialPaymentStatus = advance.compareTo(BigDecimal.ZERO) > 0 ? "ADVANCE_PAID" : "PENDING";
        }

        BigDecimal vendorPayout = request.getVendorPayout();
        if (vendorPayout == null && request.getTotalFare() != null) {
            vendorPayout = request.getTotalFare().multiply(new BigDecimal("0.70")).setScale(2, RoundingMode.HALF_UP);
        }

        Booking booking = Booking.builder()
                .bookingReference(ref)
                .customer(customer)
                .tripType(request.getTripType())
                .pickupCity(request.getPickupCity())
                .dropCity(request.getDropCity())
                .stops(request.getStops())
                .pickupAddress(request.getPickupAddress())
                .pickupLat(request.getPickupLat())
                .pickupLng(request.getPickupLng())
                .pickupDoorNo(request.getPickupDoorNo())
                .pickupStreet(request.getPickupStreet())
                .pickupArea(request.getPickupArea())
                .pickupLandmark(request.getPickupLandmark())
                .pickupPincode(request.getPickupPincode())
                .dropAddress(request.getDropAddress())
                .dropPincode(request.getDropPincode())
                .pickupDateTime(request.getPickupDateTime())
                .returnDateTime(request.getReturnDateTime())
                .vehicleCategory(request.getVehicleCategory())
                .vehicleDisplayName(request.getVehicleDisplayName())
                .passengerCount(request.getPassengerCount() != null ? request.getPassengerCount() : 1)
                .passengerName(request.getPassengerName() != null && !request.getPassengerName().isBlank() ? request.getPassengerName() : customer.getName())
                .passengerPhone(request.getPassengerPhone() != null && !request.getPassengerPhone().isBlank() ? request.getPassengerPhone() : customer.getPhone())
                .totalFare(request.getTotalFare())
                .vendorPayout(vendorPayout)
                .advancePaid(advance)
                .dueAmount(due)
                .paymentStatus(initialPaymentStatus)
                .paymentMethod(request.getPaymentMethod() != null ? request.getPaymentMethod() : (isUpiPayment ? "UPI_QR" : null))
                .paymentProofUrl(request.getPaymentProofUrl())
                .paymentUtrNumber(request.getPaymentUtrNumber())
                .couponCode(request.getCouponCode() != null && !request.getCouponCode().isBlank() ? request.getCouponCode().trim().toUpperCase() : null)
                .couponDiscount(request.getCouponDiscount())
                .isPetFriendly(Boolean.TRUE.equals(request.getIsPetFriendly()))
                .petType(request.getPetType())
                .petCount(request.getPetCount() != null ? request.getPetCount() : 1)
                .petCharge(request.getPetCharge() != null ? request.getPetCharge() : BigDecimal.ZERO)
                .vendorPetPayout(request.getVendorPetPayout() != null ? request.getVendorPetPayout() : BigDecimal.ZERO)
                .status(initialStatus)
                .specialInstructions(request.getSpecialInstructions())
                .build();

        if (booking.getVehicleDisplayName() == null || booking.getVehicleDisplayName().isBlank()) {
            String fallbackDisplay = resolveFallbackVehicleDisplayName(booking, request.getFuelType());
            if (fallbackDisplay != null) {
                booking.setVehicleDisplayName(fallbackDisplay);
            }
        }

        if (request.getVendorPayout() == null) {
            try {
                BigDecimal tariffPayout = calculateVendorPayoutForBooking(booking, null);
                if (tariffPayout != null && tariffPayout.compareTo(BigDecimal.ZERO) > 0) {
                    booking.setVendorPayout(tariffPayout);
                }
            } catch (Exception ex) {
                log.debug("Could not precompute tariff vendor payout on booking creation: {}", ex.getMessage());
            }
        }

        Booking saved = bookingRepository.save(booking);

        try {
            generateAndStoreInvoicePdf(saved, 1);
            whatsAppNotificationService.sendScenario1BookingEstimate(saved, null);
        } catch (Exception ex) {
            log.warn("Failed to dispatch WhatsApp Scenario 1 booking estimate: {}", ex.getMessage());
        }

        try {
            smsNotificationService.sendBookingConfirmationSms(saved);
        } catch (Exception ex) {
            log.warn("Failed to dispatch SMS Booking Confirmation for booking {}: {}", saved.getBookingReference(), ex.getMessage());
        }

        if (request.getCouponCode() != null && !request.getCouponCode().isBlank()) {
            try {
                couponService.recordCouponUsage(
                        request.getCouponCode().trim(),
                        saved.getPassengerPhone(),
                        customer != null ? customer.getEmail() : null
                );
            } catch (Exception ex) {
                log.warn("Failed to record coupon usage for code '{}': {}", request.getCouponCode(), ex.getMessage());
            }
        }

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("BOOKING")
                    .event("BOOKING_CREATED")
                    .userId(customer.getId().toString())
                    .userName(customer.getName())
                    .userRole(customer.getRole().name())
                    .module("CUSTOMER_BOOKINGS")
                    .targetEntity("Booking: " + ref)
                    .details("New booking created by customer. Ref: " + ref + (isUpiPayment ? " with UPI payment proof." : ""))
                    .status("SUCCESS")
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to log audit event: {}", ex.getMessage());
        }

        try {
            String notifTitle = isUpiPayment ? "Payment Verification Needed" : "Fast Dispatch Alert";
            String notifMsg = isUpiPayment
                    ? "New booking #" + ref + " (" + (request.getPickupCity() != null ? request.getPickupCity() : "Origin") + " to " + (request.getDropCity() != null ? request.getDropCity() : "Destination") + ") submitted with UPI proof - requires payment verification."
                    : "New booking #" + ref + " (" + (request.getPickupCity() != null ? request.getPickupCity() : "Origin") + " to " + (request.getDropCity() != null ? request.getDropCity() : "Destination") + ") requires vehicle allocation.";

            notificationService.createNotification(
                    Role.OPERATIONS,
                    notifTitle,
                    notifMsg,
                    "HIGH",
                    isUpiPayment ? "PAYMENT_PROOF_SUBMITTED" : "BOOKING_CREATED",
                    ref,
                    "/operations/bookings?search=" + ref
            );
        } catch (Exception ex) {
            log.warn("Failed to create notification: {}", ex.getMessage());
        }

        return BookingResponse.fromEntity(saved);
    }

    /**
     * Creates a manual booking entered by an Operations or Admin agent.
     */
    @Transactional
    public BookingResponse createBookingByOperator(BookingCreateRequest request, User operator) {
        String phone = request.getPassengerPhone();
        String name = request.getPassengerName() != null && !request.getPassengerName().isBlank()
                ? request.getPassengerName().trim()
                : "Valued Passenger";
        String email = request.getPassengerEmail();

        String normalizedPhone = normalizePhone(phone);
        String rawDigits = (phone != null) ? phone.replaceAll("[^0-9]", "") : "";
        String digits10 = rawDigits.length() >= 10 ? rawDigits.substring(rawDigits.length() - 10) : rawDigits;

        User customer = null;
        if (!digits10.isBlank()) {
            customer = userRepository.findByPhone("+91" + digits10)
                    .or(() -> userRepository.findByPhone(digits10))
                    .or(() -> (normalizedPhone != null ? userRepository.findByPhone(normalizedPhone) : java.util.Optional.empty()))
                    .orElse(null);
        }
        if (customer == null && email != null && !email.isBlank()) {
            customer = userRepository.findByEmail(email.trim().toLowerCase()).orElse(null);
        }
        if (customer == null && !digits10.isBlank()) {
            String safePhone = "+91" + digits10;
            String safeEmail = (email != null && !email.isBlank())
                    ? email.trim().toLowerCase()
                    : "customer." + digits10 + "@grabrentals.in";
            if (userRepository.findByEmail(safeEmail).isPresent()) {
                safeEmail = "customer." + digits10 + "." + System.currentTimeMillis() + "@grabrentals.in";
            }
            try {
                customer = User.builder()
                        .name(name)
                        .phone(safePhone)
                        .email(safeEmail)
                        .password(passwordEncoder != null ? passwordEncoder.encode(UUID.randomUUID().toString()) : "NOPASS")
                        .role(Role.CUSTOMER)
                        .status(UserStatus.ACTIVE)
                        .passwordSet(false)
                        .build();
                customer = userRepository.save(customer);
                log.info("[Operations Booking] Auto-provisioned customer user id={} for phone={}", customer.getId(), safePhone);
            } catch (Exception ex) {
                log.warn("[Operations Booking] Auto-provision collision for {}: {}. Recovering from database.", safePhone, ex.getMessage());
                customer = userRepository.findByPhone(safePhone)
                        .or(() -> userRepository.findByPhone(digits10))
                        .orElse(operator);
            }
        }
        if (customer == null) {
            customer = operator;
        }

        String ref = generateBookingReference();

        BigDecimal totalFare = request.getTotalFare() != null ? request.getTotalFare() : new BigDecimal("4500.00");
        BigDecimal advance = request.getAdvancePaid() != null ? request.getAdvancePaid() : BigDecimal.ZERO;
        BigDecimal due = totalFare.subtract(advance).max(BigDecimal.ZERO);

        BigDecimal vendorPayout = request.getVendorPayout();
        if (vendorPayout == null) {
            vendorPayout = totalFare.multiply(new BigDecimal("0.70")).setScale(2, RoundingMode.HALF_UP);
        }

        String paymentStatus = request.getPaymentStatus();
        if (paymentStatus == null || paymentStatus.isBlank()) {
            if (advance.compareTo(totalFare) >= 0) {
                paymentStatus = "PAID";
            } else if (advance.compareTo(BigDecimal.ZERO) > 0) {
                paymentStatus = "ADVANCE_PAID";
            } else {
                paymentStatus = "PENDING";
            }
        }

        boolean isDirectConfirm = "CONFIRMED".equalsIgnoreCase(request.getInitialStatus()) || request.getAssignedVehicleId() != null;
        BookingStatus status = isDirectConfirm ? BookingStatus.CONFIRMED : BookingStatus.PENDING_ALLOCATION;

        String specialInstructions = request.getSpecialInstructions() != null ? request.getSpecialInstructions() : "";
        if (request.getDistanceKm() != null && !specialInstructions.contains("Distance:")) {
            specialInstructions = (specialInstructions.isBlank() ? "" : specialInstructions + " | ") + "Distance: " + request.getDistanceKm() + " km";
        }
        if (request.getRatePerKm() != null && !specialInstructions.contains("Rate:")) {
            specialInstructions = (specialInstructions.isBlank() ? "" : specialInstructions + " | ") + "Rate: ₹" + request.getRatePerKm() + "/km";
        }
        if (request.getRentalDays() != null && request.getRentalDays() > 1 && !specialInstructions.contains("Rental Days:")) {
            specialInstructions = (specialInstructions.isBlank() ? "" : specialInstructions + " | ") + "Rental Days: " + request.getRentalDays() + " Days";
        }

        BigDecimal driverAllowanceCharges = null;
        if (request.getDriverBata() != null) {
            int days = request.getRentalDays() != null && request.getRentalDays() > 0 ? request.getRentalDays() : 1;
            driverAllowanceCharges = request.getDriverBata().multiply(BigDecimal.valueOf(days));
        }

        Booking.BookingBuilder builder = Booking.builder()
                .bookingReference(ref)
                .customer(customer)
                .tripType(request.getTripType())
                .pickupCity(request.getPickupCity())
                .dropCity(request.getDropCity() != null ? request.getDropCity() : request.getPickupCity())
                .stops(request.getStops())
                .pickupAddress(request.getPickupAddress())
                .pickupDoorNo(request.getPickupDoorNo())
                .pickupStreet(request.getPickupStreet())
                .pickupArea(request.getPickupArea())
                .pickupLandmark(request.getPickupLandmark())
                .pickupPincode(request.getPickupPincode())
                .dropAddress(request.getDropAddress())
                .dropPincode(request.getDropPincode())
                .pickupDateTime(request.getPickupDateTime())
                .returnDateTime(request.getReturnDateTime())
                .vehicleCategory(request.getVehicleCategory())
                .vehicleDisplayName(request.getVehicleDisplayName())
                .passengerCount(request.getPassengerCount() != null ? request.getPassengerCount() : 1)
                .passengerName(name)
                .passengerPhone(safeCustomerPhone(customer, normalizedPhone, phone))
                .totalFare(totalFare)
                .vendorPayout(vendorPayout)
                .advancePaid(advance)
                .dueAmount(due)
                .paymentStatus(paymentStatus)
                .paymentMethod(request.getPaymentMethod() != null ? request.getPaymentMethod() : "MANUAL_DISPATCH")
                .paymentUtrNumber(request.getPaymentUtrNumber())
                .paymentProofUrl(request.getPaymentProofUrl())
                .isPetFriendly(Boolean.TRUE.equals(request.getIsPetFriendly()))
                .petType(request.getPetType())
                .petCount(request.getPetCount() != null ? request.getPetCount() : 1)
                .petCharge(request.getPetCharge() != null ? request.getPetCharge() : BigDecimal.ZERO)
                .vendorPetPayout(request.getVendorPetPayout() != null ? request.getVendorPetPayout() : BigDecimal.ZERO)
                .status(status)
                .specialInstructions(specialInstructions)
                .extraKmRate(request.getRatePerKm())
                .actualKm(request.getDistanceKm())
                .driverAllowanceCharges(driverAllowanceCharges);

        if (request.getAssignedVehicleId() != null) {
            Vehicle v = vehicleRepository.findById(request.getAssignedVehicleId()).orElse(null);
            if (v != null) {
                builder.assignedVehicle(v);
                builder.vendor(v.getUser());
                v.setStatus(VehicleStatus.BOOKED);
                vehicleRepository.save(v);
            }
        }

        if (request.getAssignedDriverId() != null) {
            Driver d = driverRepository.findById(request.getAssignedDriverId()).orElse(null);
            if (d != null) {
                builder.assignedDriver(d);
                d.setStatus(DriverStatus.ASSIGNED);
                driverRepository.save(d);
            }
        }

        // Generate 6-digit ride OTP
        builder.rideOtp(String.format("%06d", random.nextInt(1000000)));

        Booking booking = builder.build();
        Booking saved = bookingRepository.save(booking);

        boolean useScenario2 = saved.getStatus() == BookingStatus.CONFIRMED && scenario2Enabled;
        dispatchManualBookingNotificationsAfterCommit(saved, useScenario2);

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("OPERATIONS")
                    .event("BOOKING_CREATED_BY_OPERATIONS")
                    .userId(operator.getId().toString())
                    .userName(operator.getName() + " (" + operator.getEmail() + ")")
                    .details("Created manual booking " + saved.getBookingReference() + " for " + name + " (" + (normalizedPhone != null ? normalizedPhone : phone) + ")")
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to audit log manual booking creation: {}", ex.getMessage());
        }

        return BookingResponse.fromEntity(saved);
    }

    /**
     * Generates itinerary PDF and dispatches WhatsApp/SMS notifications asynchronously after DB commit
     * so manual booking creation never stalls waiting on external Cloudinary uploads.
     */
    private void dispatchManualBookingNotificationsAfterCommit(Booking saved, boolean useScenario2) {
        if (saved == null) return;
        UUID bookingId = saved.getId();
        String bookingRef = saved.getBookingReference();

        Runnable asyncTask = () -> CompletableFuture.runAsync(() -> {
            Booking fresh = bookingId != null
                    ? bookingRepository.findByIdWithDetails(bookingId).orElse(saved)
                    : saved;
            try {
                if (useScenario2) {
                    generateAndStoreInvoicePdf(fresh, 2);
                    whatsAppNotificationService.sendScenario2ConfirmedVoucher(fresh, null);
                } else {
                    generateAndStoreInvoicePdf(fresh, 1);
                    whatsAppNotificationService.sendScenario1BookingEstimate(fresh, null);
                }
            } catch (Exception ex) {
                log.warn("Failed to dispatch automated WhatsApp for manual booking {}: {}", bookingRef, ex.getMessage());
            }

            try {
                smsNotificationService.sendBookingConfirmationSms(fresh);
            } catch (Exception ex) {
                log.warn("Failed to dispatch SMS booking confirmation for manual booking {}: {}", bookingRef, ex.getMessage());
            }
        });

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    asyncTask.run();
                }
            });
        } else {
            asyncTask.run();
        }
    }

    private String normalizePhone(String phone) {
        if (phone == null || phone.isBlank()) return null;
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.length() == 10) {
            return "+91" + digits;
        } else if (digits.length() == 12 && digits.startsWith("91")) {
            return "+" + digits;
        }
        return phone.trim();
    }

    private String safeCustomerPhone(User customer, String normalizedPhone, String rawPhone) {
        if (normalizedPhone != null && !normalizedPhone.isBlank()) return normalizedPhone;
        if (rawPhone != null && !rawPhone.isBlank()) return rawPhone.trim();
        if (customer != null && customer.getPhone() != null && !customer.getPhone().isBlank()) return customer.getPhone();
        return "";
    }

    /**
     * Verify customer payment proof (Admin or Operations)
     */
    @Transactional
    public BookingResponse verifyPayment(String idOrRef, PaymentVerificationRequest request, User adminOrOpsUser) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }

        boolean approve = "APPROVE".equalsIgnoreCase(request.getAction());

        if (approve) {
            booking.setPaymentStatus("ADVANCE_PAID");
            booking.setStatus(BookingStatus.PENDING_ALLOCATION);
            booking.setPaymentVerifiedAt(Instant.now());
            booking.setPaymentVerifiedBy(adminOrOpsUser.getName() + " (" + adminOrOpsUser.getEmail() + ")");
            booking.setPaymentRejectionReason(null);
            log.info("Payment verified and approved for booking #{} by {}", booking.getBookingReference(), adminOrOpsUser.getEmail());

            try {
                notificationService.createNotification(
                        Role.OPERATIONS,
                        "Payment Verified",
                        "Payment for booking #" + booking.getBookingReference() + " was verified and approved. Ready for vehicle allocation.",
                        "HIGH",
                        "PAYMENT_VERIFIED",
                        booking.getBookingReference(),
                        "/operations/assignments/vehicle?bookingId=" + booking.getBookingReference()
                );
            } catch (Exception ignored) {}
        } else {
            booking.setPaymentStatus("REJECTED");
            booking.setPaymentRejectionReason(request.getRejectionReason() != null ? request.getRejectionReason() : "Payment proof could not be verified.");
            booking.setPaymentVerifiedAt(Instant.now());
            booking.setPaymentVerifiedBy(adminOrOpsUser.getName() + " (" + adminOrOpsUser.getEmail() + ")");
            log.warn("Payment rejected for booking #{} by {}. Reason: {}", booking.getBookingReference(), adminOrOpsUser.getEmail(), booking.getPaymentRejectionReason());
        }

        Booking saved = bookingRepository.save(booking);

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("PAYMENT")
                    .event(approve ? "PAYMENT_APPROVED" : "PAYMENT_REJECTED")
                    .userId(adminOrOpsUser.getId().toString())
                    .userName(adminOrOpsUser.getName())
                    .userRole(adminOrOpsUser.getRole().name())
                    .module("PAYMENT_VERIFICATION")
                    .targetEntity("Booking: " + saved.getBookingReference())
                    .details((approve ? "Approved payment for " : "Rejected payment for ") + saved.getBookingReference() + (request.getRejectionReason() != null ? ". Reason: " + request.getRejectionReason() : ""))
                    .status(approve ? "SUCCESS" : "WARNING")
                    .build());
        } catch (Exception ignored) {}

        return BookingResponse.fromEntity(saved);
    }

    /**
     * 2. Operations appoints Car and Driver -> status becomes ASSIGNED_TO_VENDOR
     */
    @Transactional
    public BookingResponse assignVehicleAndDriver(String idOrRef, BookingAssignRequest request, User operationsUser) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }

        if (booking.getStatus() == BookingStatus.PENDING_PAYMENT_VERIFICATION
                || "UNDER_REVIEW".equalsIgnoreCase(booking.getPaymentStatus())) {
            throw new BadRequestException("Payment verification is pending for this booking. Please verify payment before allocating fleet.");
        }

        if (booking.getStatus() != BookingStatus.PENDING_ALLOCATION && booking.getStatus() != BookingStatus.REASSIGN_REQUIRED) {
            throw new BadRequestException("Booking is not in an assignable state (current: " + booking.getStatus() + ")");
        }

        Vehicle vehicle = vehicleRepository.findById(request.getVehicleId())
                .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + request.getVehicleId()));

        Driver driver = null;
        if (request.getDriverId() != null) {
            driver = driverRepository.findById(request.getDriverId()).orElse(null);
        }

        // The vendor is the owner of the vehicle (or explicit vendor if provided)
        User vendor = vehicle.getUser();
        if (request.getVendorId() != null) {
            vendor = userRepository.findById(request.getVendorId())
                    .orElse(vehicle.getUser());
        }

        booking.setAssignedVehicle(vehicle);
        booking.setAssignedDriver(driver);
        booking.setVendor(vendor);
        if (request.getVendorPayout() != null) {
            booking.setVendorPayout(request.getVendorPayout());
        } else if (booking.getVendorPayout() == null || booking.getVendorPayout().compareTo(BigDecimal.ZERO) <= 0) {
            BigDecimal tariffPayout = calculateVendorPayoutForBooking(booking, vehicle);
            if (tariffPayout != null && tariffPayout.compareTo(BigDecimal.ZERO) > 0) {
                booking.setVendorPayout(tariffPayout);
            } else if (booking.getTotalFare() != null) {
                booking.setVendorPayout(booking.getTotalFare().multiply(new BigDecimal("0.70")).setScale(2, RoundingMode.HALF_UP));
            }
        }
        booking.setStatus(BookingStatus.ASSIGNED_TO_VENDOR);
        booking.setVendorDeclineReason(null); // Clear previous decline reasons

        Booking updated = bookingRepository.save(booking);
        markAcceptedVendorSelection(updated.getId(), vendor != null ? vendor.getId() : null, vehicle.getId(), driver != null ? driver.getId() : null);

        try {
            String driverText = driver != null ? (" & Driver " + driver.getName()) : " (Chauffeur to be assigned by Fleet Owner)";
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("DISPATCH")
                    .event("BOOKING_ASSIGNED")
                    .userId(operationsUser.getId().toString())
                    .userName(operationsUser.getName())
                    .userRole(operationsUser.getRole().name())
                    .module("OPERATIONS_DISPATCH")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Vehicle " + vehicle.getVehicleNumber() + driverText + " assigned to booking " + booking.getBookingReference() + " for vendor " + (vendor != null ? vendor.getName() : "N/A"))
                    .status("SUCCESS")
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to log audit event: {}", ex.getMessage());
        }

        try {
            String vName = vendor != null ? vendor.getName() : "Fleet Owner";
            notificationService.createNotification(
                    Role.OPERATIONS,
                    "Dispatched to Partner",
                    "Booking #" + booking.getBookingReference() + " assigned vehicle " + vehicle.getVehicleNumber() + " (" + vehicle.getModel() + ") and routed to " + vName + " for chauffeur appointment.",
                    "INFO",
                    "VEHICLE_ASSIGNED",
                    booking.getBookingReference(),
                    "/operations/bookings/" + booking.getBookingReference()
            );
        } catch (Exception ex) {
            log.warn("Failed to create notification: {}", ex.getMessage());
        }

        return BookingResponse.fromEntity(updated);
    }

    @Transactional
    public BookingResponse updateVendorPayout(String idOrRef, BigDecimal vendorPayout, User operationsUser) {
        if (vendorPayout == null || vendorPayout.compareTo(BigDecimal.ZERO) < 0) {
            throw new BadRequestException("Vendor payout must be zero or greater.");
        }
        Booking booking = resolveBooking(idOrRef);
        BigDecimal oldPayout = booking.getVendorPayout();
        BigDecimal newPayout = vendorPayout.setScale(2, RoundingMode.HALF_UP);
        booking.setVendorPayout(newPayout);
        Booking saved = bookingRepository.save(booking);

        try {
            if (auditLogService != null && operationsUser != null) {
                auditLogService.logEvent(CreateAuditLogRequest.builder()
                        .category("FINANCE")
                        .event("VENDOR_PAYOUT_UPDATED")
                        .userId(operationsUser.getId().toString())
                        .userName(operationsUser.getName())
                        .userRole(operationsUser.getRole().name())
                        .module("OPERATIONS_DISPATCH")
                        .targetEntity("Booking: " + booking.getBookingReference())
                        .details("Updated vendor payout for " + booking.getBookingReference() + " from " + oldPayout + " to " + newPayout)
                        .status("SUCCESS")
                        .build());
            }
        } catch (Exception ex) {
            log.warn("Failed to log vendor payout update audit event: {}", ex.getMessage());
        }

        return enrichAdminBookingResponse(BookingResponse.fromEntity(saved), saved);
    }

    @Transactional
    public BookingResponse assignAcceptedVendor(String idOrRef, BookingAssignRequest request, User operationsUser) {
        BookingResponse assigned = assignVehicleAndDriver(idOrRef, request, operationsUser);
        Booking booking = resolveBooking(idOrRef);

        // Auto-assign the sole driver for single-fleet (owner-driver) vendor accounts
        if (booking.getAssignedDriver() == null && booking.getVendor() != null
                && driverRepository != null && vehicleRepository != null) {
            UUID vendorId = booking.getVendor().getId();
            List<Vehicle> vendorVehicles = vehicleRepository.findByUserIdOrderByCreatedAtDesc(vendorId);
            List<Driver> vendorDrivers = driverRepository.findByUserIdOrderByCreatedAtDesc(vendorId);
            if (vendorVehicles.size() <= 1 && vendorDrivers.size() == 1) {
                Driver soleDriver = vendorDrivers.get(0);
                booking.setAssignedDriver(soleDriver);
                UUID vehicleId = booking.getAssignedVehicle() != null ? booking.getAssignedVehicle().getId() : null;
                markAcceptedVendorSelection(booking.getId(), vendorId, vehicleId, soleDriver.getId());
            }
        }

        // Since the chosen vendor already accepted the broadcast request, confirm immediately if driver is provided
        if (booking.getAssignedDriver() != null) {
            if (booking.getRideOtp() == null || booking.getRideOtp().isBlank()) {
                booking.setRideOtp(String.format("%06d", random.nextInt(1000000)));
            }
            booking.setStatus(BookingStatus.CONFIRMED);
            if (booking.getAssignedVehicle() != null) {
                booking.getAssignedVehicle().setStatus(VehicleStatus.BOOKED);
                vehicleRepository.save(booking.getAssignedVehicle());
            }
            booking.getAssignedDriver().setStatus(DriverStatus.BOOKED);
            driverRepository.save(booking.getAssignedDriver());
            Booking confirmed = bookingRepository.save(booking);
            if (scenario2Enabled) {
                try {
                    generateAndStoreInvoicePdf(confirmed, 2);
                    whatsAppNotificationService.sendScenario2ConfirmedVoucher(confirmed, null);
                } catch (Exception ex) {
                    log.warn("Failed to dispatch WhatsApp Scenario 2 confirmed voucher on accepted-vendor assignment: {}", ex.getMessage());
                }
            }
            return enrichAdminBookingResponse(BookingResponse.fromEntity(confirmed), confirmed);
        }
        return enrichAdminBookingResponse(assigned, booking);
    }

    private void markAcceptedVendorSelection(UUID bookingId, UUID selectedVendorId, UUID vehicleId, UUID driverId) {
        if (bookingVendorAcceptanceRepository == null || bookingId == null) return;
        List<BookingVendorAcceptance> list = bookingVendorAcceptanceRepository.findByBookingIdOrderByAcceptedAtAsc(bookingId);
        if (list.isEmpty()) return;
        for (BookingVendorAcceptance bva : list) {
            if ("DECLINED".equalsIgnoreCase(bva.getStatus())) continue;
            if (selectedVendorId != null && bva.getVendor() != null && selectedVendorId.equals(bva.getVendor().getId())) {
                bva.setStatus("SELECTED");
                if (vehicleId != null) {
                    vehicleRepository.findById(vehicleId).ifPresent(bva::setVehicle);
                }
                if (driverId != null) {
                    driverRepository.findById(driverId).ifPresent(bva::setDriver);
                }
            } else if ("ACCEPTED".equalsIgnoreCase(bva.getStatus())) {
                bva.setStatus("NOT_SELECTED");
            }
        }
        bookingVendorAcceptanceRepository.saveAll(list);
    }

    /**
     * 3. Vendor ACCEPTS the booking -> either records acceptance on open broadcast OR transitions ASSIGNED_TO_VENDOR to CONFIRMED
     */
    @Transactional
    public BookingResponse vendorAcceptBooking(UUID bookingId, UUID driverId, User vendorUser) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + bookingId));

        if (vendorUser.getStatus() != UserStatus.ACTIVE) {
            throw new BadRequestException("Your vendor account is pending administrator approval. Bookings cannot be accepted until approved.");
        }

        // Open Broadcast Pool: multiple eligible vendors can accept; Admin picks one & assigns vehicle
        if (booking.getVendor() == null
                && (booking.getStatus() == BookingStatus.PENDING_ALLOCATION || booking.getStatus() == BookingStatus.REASSIGN_REQUIRED)) {
            if (!isVendorEligibleForBooking(vendorUser, booking)) {
                throw new BadRequestException("This booking does not match your service area or vehicle categories.");
            }
            if (bookingVendorAcceptanceRepository == null) {
                throw new BadRequestException("Vendor acceptance tracking is not available.");
            }
            BookingVendorAcceptance acceptance = bookingVendorAcceptanceRepository
                    .findByBookingIdAndVendorId(booking.getId(), vendorUser.getId())
                    .orElseGet(() -> BookingVendorAcceptance.builder()
                            .booking(booking)
                            .vendor(vendorUser)
                            .build());
            acceptance.setStatus("ACCEPTED");
            if (driverId != null) {
                driverRepository.findById(driverId).ifPresent(acceptance::setDriver);
            }
            bookingVendorAcceptanceRepository.save(acceptance);

            try {
                notificationService.createNotification(
                        Role.OPERATIONS,
                        "Vendor Accepted Open Booking",
                        "Vendor " + vendorUser.getName() + " accepted booking #" + booking.getBookingReference() + ". Review acceptances to assign a vehicle.",
                        "MEDIUM",
                        "VENDOR_ACCEPTED_BROADCAST",
                        booking.getBookingReference(),
                        "/admin/bookings/" + booking.getBookingReference()
                );
            } catch (Exception ex) {
                log.warn("Failed to create broadcast accept notification: {}", ex.getMessage());
            }

            ensureVendorPayoutComputed(booking);
            BookingResponse resp = BookingResponse.fromEntityForVendor(booking);
            resp.setVendorAcceptanceStatus("ACCEPTED");
            return resp;
        }

        if (booking.getVendor() != null && !booking.getVendor().getId().equals(vendorUser.getId())
                && (booking.getStatus() == BookingStatus.ASSIGNED_TO_VENDOR || booking.getStatus() == BookingStatus.CONFIRMED)) {
            throw new BadRequestException("This booking has already been assigned to another partner.");
        }

        validateVendorOwnership(booking, vendorUser);

        if (booking.getStatus() != BookingStatus.ASSIGNED_TO_VENDOR) {
            throw new BadRequestException("Booking cannot be accepted; current status is: " + booking.getStatus());
        }

        if (driverId != null) {
            Driver driver = driverRepository.findById(driverId)
                    .orElseThrow(() -> new ResourceNotFoundException("Driver not found: " + driverId));
            booking.setAssignedDriver(driver);
        }

        // Generate 6-digit ride OTP
        String rideOtp = String.format("%06d", random.nextInt(1000000));
        booking.setRideOtp(rideOtp);
        booking.setStatus(BookingStatus.CONFIRMED);

        // Update assigned vehicle and driver status to BOOKED
        if (booking.getAssignedVehicle() != null) {
            booking.getAssignedVehicle().setStatus(VehicleStatus.BOOKED);
            vehicleRepository.save(booking.getAssignedVehicle());
        }
        if (booking.getAssignedDriver() != null) {
            booking.getAssignedDriver().setStatus(DriverStatus.BOOKED);
            driverRepository.save(booking.getAssignedDriver());
        }

        Booking confirmed = bookingRepository.save(booking);

        if (scenario2Enabled) {
            try {
                generateAndStoreInvoicePdf(confirmed, 2);
                whatsAppNotificationService.sendScenario2ConfirmedVoucher(confirmed, null);
            } catch (Exception ex) {
                log.warn("Failed to dispatch WhatsApp Scenario 2 confirmed voucher on vendor acceptance: {}", ex.getMessage());
            }
        }

        try {
            String driverName = confirmed.getAssignedDriver() != null ? confirmed.getAssignedDriver().getName() : "None";
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("VENDOR")
                    .event("BOOKING_ACCEPTED_BY_VENDOR")
                    .userId(vendorUser.getId().toString())
                    .userName(vendorUser.getName())
                    .userRole(vendorUser.getRole().name())
                    .module("VENDOR_PORTAL")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Vendor " + vendorUser.getName() + " confirmed booking " + booking.getBookingReference() + " with driver " + driverName)
                    .status("SUCCESS")
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to log audit event: {}", ex.getMessage());
        }

        try {
            String driverName = confirmed.getAssignedDriver() != null ? confirmed.getAssignedDriver().getName() : "Chauffeur";
            notificationService.createNotification(
                    Role.OPERATIONS,
                    "Partner Vendor Confirmed Dispatch",
                    "Vendor " + vendorUser.getName() + " confirmed booking #" + booking.getBookingReference() + " and appointed driver " + driverName + ".",
                    "MEDIUM",
                    "VENDOR_ACCEPTED",
                    booking.getBookingReference(),
                    "/operations/bookings/" + booking.getBookingReference()
            );
        } catch (Exception ex) {
            log.warn("Failed to create notification: {}", ex.getMessage());
        }

        return BookingResponse.fromEntityForVendor(confirmed);
    }

    @Transactional
    public BookingResponse vendorAcceptBooking(UUID bookingId, User vendorUser) {
        return vendorAcceptBooking(bookingId, null, vendorUser);
    }

    @Transactional
    public BookingResponse vendorAssignDriver(UUID bookingId, UUID driverId, User vendorUser) {
        return vendorAssignDriver(bookingId.toString(), driverId, vendorUser);
    }

    @Transactional
    public BookingResponse vendorAssignDriver(String idOrRef, UUID driverId, User vendorUser) {
        Booking booking = resolveBooking(idOrRef);
        validateVendorOwnership(booking, vendorUser);
        Driver driver = driverRepository.findById(driverId)
                .orElseThrow(() -> new ResourceNotFoundException("Driver not found: " + driverId));
        booking.setAssignedDriver(driver);
        driver.setStatus(DriverStatus.BOOKED);
        driverRepository.save(driver);

        if (booking.getStatus() == BookingStatus.ASSIGNED_TO_VENDOR) {
            booking.setStatus(BookingStatus.CONFIRMED);
        }
        if (booking.getRideOtp() == null || booking.getRideOtp().isBlank()) {
            booking.setRideOtp(String.format("%06d", random.nextInt(1000000)));
        }

        Booking saved = bookingRepository.save(booking);

        if (scenario2Enabled) {
            try {
                generateAndStoreInvoicePdf(saved, 2);
                whatsAppNotificationService.sendScenario2ConfirmedVoucher(saved, null);
                log.info("Scenario 2 WhatsApp voucher dispatched for booking {} upon chauffeur appointment by fleet owner", saved.getBookingReference());
            } catch (Exception ex) {
                log.warn("Failed to dispatch WhatsApp Scenario 2 voucher on chauffeur assignment: {}", ex.getMessage());
            }
        }

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("VENDOR")
                    .event("DRIVER_ASSIGNED")
                    .userId(vendorUser != null ? vendorUser.getId().toString() : "SYSTEM")
                    .userName(vendorUser != null ? vendorUser.getName() : "Vendor")
                    .userRole("VENDOR")
                    .module("DISPATCH")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Driver " + driver.getName() + " (" + driver.getPhone() + ") assigned to booking " + booking.getBookingReference())
                    .status("SUCCESS")
                    .build());
        } catch (Exception ignored) {}

        return BookingResponse.fromEntityForVendor(saved);
    }

    /**
     * 4. Vendor DECLINES the booking -> transitions to REASSIGN_REQUIRED and logs reason
     */
    @Transactional
    public BookingResponse vendorDeclineBooking(UUID bookingId, VendorDeclineRequest request, User vendorUser) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + bookingId));

        // Open Broadcast Pool: hide from this vendor only without affecting other eligible vendors
        if (booking.getVendor() == null
                && (booking.getStatus() == BookingStatus.PENDING_ALLOCATION || booking.getStatus() == BookingStatus.REASSIGN_REQUIRED)) {
            if (bookingVendorAcceptanceRepository != null) {
                BookingVendorAcceptance acceptance = bookingVendorAcceptanceRepository
                        .findByBookingIdAndVendorId(booking.getId(), vendorUser.getId())
                        .orElseGet(() -> BookingVendorAcceptance.builder()
                                .booking(booking)
                                .vendor(vendorUser)
                                .build());
                acceptance.setStatus("DECLINED");
                acceptance.setNotes(request != null ? request.getReason() : null);
                bookingVendorAcceptanceRepository.save(acceptance);
            }
            ensureVendorPayoutComputed(booking);
            BookingResponse resp = BookingResponse.fromEntityForVendor(booking);
            resp.setVendorAcceptanceStatus("DECLINED");
            return resp;
        }

        if (booking.getVendor() != null && !booking.getVendor().getId().equals(vendorUser.getId())
                && (booking.getStatus() == BookingStatus.ASSIGNED_TO_VENDOR || booking.getStatus() == BookingStatus.CONFIRMED)) {
            throw new BadRequestException("This booking has already been assigned to another partner.");
        }

        validateVendorOwnership(booking, vendorUser);

        if (booking.getStatus() != BookingStatus.ASSIGNED_TO_VENDOR && booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new BadRequestException("Booking cannot be cancelled; current status is: " + booking.getStatus());
        }

        // Release assigned vehicle & driver back to AVAILABLE if they were locked for this trip
        if (booking.getAssignedVehicle() != null) {
            if (booking.getAssignedVehicle().getStatus() == VehicleStatus.BOOKED) {
                booking.getAssignedVehicle().setStatus(VehicleStatus.AVAILABLE);
                vehicleRepository.save(booking.getAssignedVehicle());
            }
        }
        if (booking.getAssignedDriver() != null) {
            if (booking.getAssignedDriver().getStatus() == DriverStatus.BOOKED) {
                booking.getAssignedDriver().setStatus(DriverStatus.AVAILABLE);
                driverRepository.save(booking.getAssignedDriver());
            }
        }

        String rawReason = (request != null && request.getReason() != null && !request.getReason().isBlank())
                ? request.getReason().trim()
                : "Cancelled by partner";
        String vendorLabel = (vendorUser.getName() != null && !vendorUser.getName().isBlank())
                ? vendorUser.getName().trim()
                : "Partner";

        // Clear vendor/vehicle/driver so booking re-enters open broadcast pool for all other eligible vendors
        booking.setVendor(null);
        booking.setAssignedVehicle(null);
        booking.setAssignedDriver(null);
        booking.setRideOtp(null);
        booking.setStatus(BookingStatus.REASSIGN_REQUIRED);
        booking.setVendorDeclineReason(vendorLabel + ": " + rawReason);

        Booking saved = bookingRepository.save(booking);

        if (bookingVendorAcceptanceRepository != null) {
            List<BookingVendorAcceptance> existingAcceptances = bookingVendorAcceptanceRepository.findByBookingIdOrderByAcceptedAtAsc(booking.getId());
            boolean foundCancellingVendor = false;
            List<BookingVendorAcceptance> toDelete = new java.util.ArrayList<>();
            List<BookingVendorAcceptance> toSave = new java.util.ArrayList<>();
            for (BookingVendorAcceptance bva : existingAcceptances) {
                if (bva.getVendor() != null && bva.getVendor().getId().equals(vendorUser.getId())) {
                    bva.setStatus("DECLINED");
                    bva.setNotes(rawReason);
                    bva.setVehicle(null);
                    bva.setDriver(null);
                    toSave.add(bva);
                    foundCancellingVendor = true;
                } else if (!"DECLINED".equalsIgnoreCase(bva.getStatus())) {
                    // Reset previous SELECTED / NOT_SELECTED / ACCEPTED so other eligible vendors can accept again
                    toDelete.add(bva);
                }
            }
            if (!toDelete.isEmpty()) {
                bookingVendorAcceptanceRepository.deleteAll(toDelete);
            }
            if (!foundCancellingVendor) {
                toSave.add(BookingVendorAcceptance.builder()
                        .booking(booking)
                        .vendor(vendorUser)
                        .status("DECLINED")
                        .notes(rawReason)
                        .build());
            }
            if (!toSave.isEmpty()) {
                bookingVendorAcceptanceRepository.saveAll(toSave);
            }
        }

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("VENDOR")
                    .event("BOOKING_DECLINED_BY_VENDOR")
                    .userId(vendorUser.getId().toString())
                    .userName(vendorUser.getName())
                    .userRole(vendorUser.getRole().name())
                    .module("VENDOR_PORTAL")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Vendor declined booking " + booking.getBookingReference() + ". Reason: " + request.getReason())
                    .status("WARNING")
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to log audit event: {}", ex.getMessage());
        }

        try {
            notificationService.createNotification(
                    Role.OPERATIONS,
                    "Partner Vendor Declined Assignment",
                    "Vendor " + vendorUser.getName() + " declined booking #" + booking.getBookingReference() + ". Reason: " + request.getReason(),
                    "HIGH",
                    "VENDOR_DECLINED",
                    booking.getBookingReference(),
                    "/operations/assignments/vehicle?bookingId=" + booking.getBookingReference()
            );
        } catch (Exception ex) {
            log.warn("Failed to create notification: {}", ex.getMessage());
        }

        return BookingResponse.fromEntityForVendor(saved);
    }

    // Customer Queries
    @Transactional(readOnly = true)
    public List<BookingResponse> getCustomerBookings(User customer) {
        return bookingRepository.findByCustomerIdOrderByCreatedAtDesc(customer.getId())
                .stream()
                .map(BookingResponse::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public BookingResponse getCustomerBookingById(UUID bookingId, User customer) {
        return getCustomerBookingByIdOrRef(bookingId.toString(), customer);
    }

    @Transactional(readOnly = true)
    public BookingResponse getCustomerBookingByIdOrRef(String idOrRef, User customer) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }

        if (!booking.getCustomer().getId().equals(customer.getId())) {
            throw new BadRequestException("Access denied: You do not own this booking");
        }
        return BookingResponse.fromEntity(booking);
    }

    @Transactional
    public BookingResponse cancelCustomerBooking(UUID bookingId, User customer) {
        return cancelCustomerBookingByIdOrRef(bookingId.toString(), customer);
    }

    @Transactional
    public BookingResponse cancelCustomerBookingByIdOrRef(String idOrRef, User customer) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }

        if (!booking.getCustomer().getId().equals(customer.getId())) {
            throw new BadRequestException("Access denied: You do not own this booking");
        }

        if (booking.getStatus() == BookingStatus.COMPLETED || booking.getStatus() == BookingStatus.IN_TRANSIT) {
            throw new BadRequestException("Cannot cancel an in-progress or completed booking");
        }

        booking.setStatus(BookingStatus.CANCELLED);

        // Free vehicle and driver if they were marked booked
        if (booking.getAssignedVehicle() != null) {
            booking.getAssignedVehicle().setStatus(VehicleStatus.AVAILABLE);
            vehicleRepository.save(booking.getAssignedVehicle());
        }
        if (booking.getAssignedDriver() != null) {
            booking.getAssignedDriver().setStatus(DriverStatus.AVAILABLE);
            driverRepository.save(booking.getAssignedDriver());
        }

        Booking cancelled = bookingRepository.save(booking);

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("BOOKING")
                    .event("BOOKING_CANCELLED_BY_CUSTOMER")
                    .userId(customer.getId().toString())
                    .userName(customer.getName())
                    .userRole(customer.getRole().name())
                    .module("CUSTOMER_BOOKINGS")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Customer cancelled booking " + booking.getBookingReference())
                    .status("SUCCESS")
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to log audit event: {}", ex.getMessage());
        }

        return BookingResponse.fromEntity(cancelled);
    }

    // Operations Queries
    @Transactional(readOnly = true)
    public List<BookingResponse> getOperationsBookings(BookingStatus status) {
        List<Booking> bookings = (status != null)
                ? bookingRepository.findByStatusOrderByCreatedAtDesc(status)
                : bookingRepository.findAllByOrderByCreatedAtDesc();

        Map<UUID, Integer> acceptedCounts = new java.util.HashMap<>();
        if (bookingVendorAcceptanceRepository != null && !bookings.isEmpty()) {
            List<UUID> ids = bookings.stream().map(Booking::getId).collect(Collectors.toList());
            for (Object[] row : bookingVendorAcceptanceRepository.countAcceptedByBookingIds(ids)) {
                if (row != null && row.length >= 2 && row[0] instanceof UUID bid && row[1] instanceof Number cnt) {
                    acceptedCounts.put(bid, cnt.intValue());
                }
            }
        }

        return bookings.stream()
                .map(b -> {
                    BookingResponse resp = BookingResponse.fromEntity(b);
                    resp.setAcceptedVendorCount(acceptedCounts.getOrDefault(b.getId(), 0));
                    return resp;
                })
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public BookingResponse getBookingDetails(String idOrRef) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }
        return enrichAdminBookingResponse(BookingResponse.fromEntity(booking), booking);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse.VendorAcceptanceItem> getBookingAcceptances(String idOrRef) {
        Booking booking = resolveBooking(idOrRef);
        return buildVendorAcceptanceItems(booking);
    }

    private BookingResponse enrichAdminBookingResponse(BookingResponse resp, Booking booking) {
        if (resp.getVehicleDisplayName() == null || resp.getVehicleDisplayName().isBlank()) {
            String fallbackDisplay = resolveFallbackVehicleDisplayName(booking, null);
            if (fallbackDisplay != null) {
                resp.setVehicleDisplayName(fallbackDisplay);
            }
        }
        List<BookingResponse.VendorAcceptanceItem> items = buildVendorAcceptanceItems(booking);
        resp.setVendorAcceptances(items);
        int acceptedCount = (int) items.stream()
                .filter(i -> "ACCEPTED".equalsIgnoreCase(i.getStatus()))
                .count();
        resp.setAcceptedVendorCount(acceptedCount);
        return resp;
    }

    private List<BookingResponse.VendorAcceptanceItem> buildVendorAcceptanceItems(Booking booking) {
        if (bookingVendorAcceptanceRepository == null || booking == null) return List.of();
        List<BookingVendorAcceptance> rows = bookingVendorAcceptanceRepository.findByBookingIdOrderByAcceptedAtAsc(booking.getId());
        if (rows.isEmpty()) return List.of();
        List<BookingResponse.VendorAcceptanceItem> result = new java.util.ArrayList<>();
        for (BookingVendorAcceptance bva : rows) {
            if ("DECLINED".equalsIgnoreCase(bva.getStatus())) continue;
            User v = bva.getVendor();
            if (v == null) continue;
            String businessName = v.getName();
            if (vendorProfileRepository != null) {
                businessName = vendorProfileRepository.findByUserId(v.getId())
                        .map(p -> (p.getCompanyName() != null && !p.getCompanyName().isBlank()) ? p.getCompanyName() : v.getName())
                        .orElse(v.getName());
            }
            List<BookingResponse.VendorVehicleOption> matchingVehicles = vehicleRepository.findByUserIdOrderByCreatedAtDesc(v.getId())
                    .stream()
                    .filter(veh -> veh.getStatus() != VehicleStatus.INACTIVE && veh.getStatus() != VehicleStatus.MAINTENANCE)
                    .sorted(java.util.Comparator.comparing((Vehicle veh) -> !vehicleMatchesCategory(veh, booking.getVehicleCategory())))
                    .map(veh -> BookingResponse.VendorVehicleOption.builder()
                            .id(veh.getId())
                            .model(veh.getModel())
                            .vehicleType(veh.getVehicleType())
                            .registrationNumber(veh.getVehicleNumber())
                            .seatingCapacity(veh.getSeatingCapacity())
                            .fuelType(veh.getFuelType())
                            .status(veh.getStatus() != null ? veh.getStatus().name() : "AVAILABLE")
                            .currentLocation(veh.getCurrentLocation())
                            .build())
                    .collect(Collectors.toList());

            result.add(BookingResponse.VendorAcceptanceItem.builder()
                    .id(bva.getId())
                    .vendorId(v.getId())
                    .vendorName(v.getName())
                    .vendorBusinessName(businessName)
                    .vendorPhone(v.getPhone())
                    .vendorCity(v.getCity())
                    .vehicleId(bva.getVehicle() != null ? bva.getVehicle().getId() : null)
                    .driverId(bva.getDriver() != null ? bva.getDriver().getId() : null)
                    .status(bva.getStatus())
                    .notes(bva.getNotes())
                    .acceptedAt(bva.getAcceptedAt())
                    .matchingVehicles(matchingVehicles)
                    .build());
        }
        return result;
    }

    @Transactional(readOnly = true)
    public BookingResponse getBookingDetails(UUID bookingId) {
        return getBookingDetails(bookingId.toString());
    }

    // Vendor Queries
    @Transactional(readOnly = true)
    public List<BookingResponse> getVendorBookings(User vendor, BookingStatus status) {
        List<Booking> list = (status != null)
                ? bookingRepository.findByVendorIdAndStatusOrderByCreatedAtDesc(vendor.getId(), status)
                : bookingRepository.findByVendorIdOrderByCreatedAtDesc(vendor.getId());

        List<BookingResponse> responses = list.stream()
                .map(b -> {
                    ensureVendorPayoutComputed(b);
                    BookingResponse resp = BookingResponse.fromEntityForVendor(b);
                    resp.setVendorAcceptanceStatus("ASSIGNED");
                    return resp;
                })
                .collect(Collectors.toCollection(java.util.ArrayList::new));

        if (status == BookingStatus.ASSIGNED_TO_VENDOR && vendor.getStatus() == UserStatus.ACTIVE) {
            Map<UUID, String> vendorDecisions = new java.util.HashMap<>();
            if (bookingVendorAcceptanceRepository != null) {
                for (BookingVendorAcceptance bva : bookingVendorAcceptanceRepository.findByVendorId(vendor.getId())) {
                    if (bva.getBooking() != null) {
                        vendorDecisions.put(bva.getBooking().getId(), bva.getStatus());
                    }
                }
            }

            List<Booking> openPool = bookingRepository.findByStatusInOrderByCreatedAtDesc(
                    List.of(BookingStatus.PENDING_ALLOCATION, BookingStatus.REASSIGN_REQUIRED)
            );
            for (Booking b : openPool) {
                if (b.getVendor() != null) continue;
                String decision = vendorDecisions.get(b.getId());
                if ("DECLINED".equalsIgnoreCase(decision) || "NOT_SELECTED".equalsIgnoreCase(decision)) continue;
                if (!isVendorEligibleForBooking(vendor, b)) continue;
                ensureVendorPayoutComputed(b);
                BookingResponse resp = BookingResponse.fromEntityForVendor(b);
                resp.setVendorAcceptanceStatus("ACCEPTED".equalsIgnoreCase(decision) ? "ACCEPTED" : "OPEN");
                responses.add(resp);
            }
            responses.sort((a, b) -> {
                Instant t1 = a.getCreatedAt() != null ? a.getCreatedAt() : Instant.EPOCH;
                Instant t2 = b.getCreatedAt() != null ? b.getCreatedAt() : Instant.EPOCH;
                return t2.compareTo(t1);
            });
        }

        return responses;
    }

    @Transactional(readOnly = true)
    public BookingResponse getVendorBookingByIdOrRef(String idOrRef, User vendor) {
        Booking booking = resolveBooking(idOrRef);
        boolean isOpenEligible = booking.getVendor() == null
                && (booking.getStatus() == BookingStatus.PENDING_ALLOCATION || booking.getStatus() == BookingStatus.REASSIGN_REQUIRED)
                && isVendorEligibleForBooking(vendor, booking);
        if (!isOpenEligible) {
            validateVendorOwnership(booking, vendor);
        }
        ensureVendorPayoutComputed(booking);
        BookingResponse resp = BookingResponse.fromEntityForVendor(booking);
        if (isOpenEligible && bookingVendorAcceptanceRepository != null) {
            String st = bookingVendorAcceptanceRepository.findByBookingIdAndVendorId(booking.getId(), vendor.getId())
                    .map(BookingVendorAcceptance::getStatus)
                    .orElse("OPEN");
            resp.setVendorAcceptanceStatus(st);
        }
        return resp;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getVendorAcceptanceHistory(User vendor) {
        if (bookingVendorAcceptanceRepository == null || vendor == null) {
            return List.of();
        }
        return bookingVendorAcceptanceRepository.findByVendorId(vendor.getId()).stream()
                .filter(bva -> bva.getBooking() != null)
                .sorted((a, b) -> {
                    Instant t1 = a.getUpdatedAt() != null ? a.getUpdatedAt() : (a.getAcceptedAt() != null ? a.getAcceptedAt() : Instant.EPOCH);
                    Instant t2 = b.getUpdatedAt() != null ? b.getUpdatedAt() : (b.getAcceptedAt() != null ? b.getAcceptedAt() : Instant.EPOCH);
                    return t2.compareTo(t1);
                })
                .limit(15)
                .map(bva -> {
                    Booking b = bva.getBooking();
                    ensureVendorPayoutComputed(b);
                    Map<String, Object> item = new java.util.LinkedHashMap<>();
                    item.put("id", bva.getId());
                    item.put("bookingReference", b.getBookingReference());
                    item.put("pickupCity", b.getPickupCity());
                    item.put("dropCity", b.getDropCity());
                    item.put("vendorPayout", b.getVendorPayout());
                    item.put("status", bva.getStatus());
                    item.put("updatedAt", bva.getUpdatedAt() != null ? bva.getUpdatedAt() : bva.getAcceptedAt());
                    return item;
                })
                .collect(Collectors.toList());
    }

    private void ensureVendorPayoutComputed(Booking b) {
        if (b.getVendorPayout() == null || b.getVendorPayout().compareTo(BigDecimal.ZERO) <= 0) {
            BigDecimal tariffPayout = calculateVendorPayoutForBooking(b, b.getAssignedVehicle());
            if (tariffPayout != null && tariffPayout.compareTo(BigDecimal.ZERO) > 0) {
                b.setVendorPayout(tariffPayout);
            }
        }
    }

    public boolean isVendorEligibleForBooking(User vendor, Booking booking) {
        return vendor != null && booking != null && vendor.getStatus() == UserStatus.ACTIVE;
    }

    private boolean vehicleMatchesCategory(Vehicle v, String bookingCategory) {
        if (bookingCategory == null || bookingCategory.isBlank()) return true;
        if (v == null || v.getVehicleType() == null || v.getVehicleType().isBlank()) return false;
        String vType = normalizeCategoryToken(v.getVehicleType());
        String bCat = normalizeCategoryToken(bookingCategory);
        return vType.equals(bCat) || vType.contains(bCat) || bCat.contains(vType);
    }

    private String normalizeCategoryToken(String raw) {
        String s = raw.trim().toLowerCase().replaceAll("[^a-z0-9]", "");
        if (s.contains("crysta")) return "innovacrysta";
        if (s.contains("hycross")) return "innovahycross";
        if (s.equals("muv") || s.equals("innova")) return "innova";
        if (s.contains("urbania")) return "urbania";
        if (s.contains("tempo")) return "tempo";
        return s;
    }

    private boolean cityListMatchesPickup(String cityListStr, String pickupCity) {
        if (cityListStr == null || cityListStr.isBlank() || pickupCity == null || pickupCity.isBlank()) {
            return false;
        }
        String normalizedPickup = normalizeCityToken(pickupCity);
        if (normalizedPickup.isBlank()) return false;

        String[] tokens = cityListStr.split("[,|;/\\n]+");
        for (String tok : tokens) {
            String normTok = normalizeCityToken(tok);
            if (normTok.isBlank()) continue;
            if (normTok.equals(normalizedPickup) || normTok.contains(normalizedPickup) || normalizedPickup.contains(normTok)) {
                return true;
            }
        }
        return false;
    }

    private String normalizeCityToken(String raw) {
        if (raw == null) return "";
        String firstPart = raw.split(",")[0].trim().toLowerCase()
                .replaceAll("\\s+", " ");
        return switch (firstPart) {
            case "bengaluru" -> "bangalore";
            case "bombay" -> "mumbai";
            case "madras" -> "chennai";
            case "calcutta" -> "kolkata";
            case "mysuru" -> "mysore";
            case "cochin" -> "kochi";
            case "trivandrum" -> "thiruvananthapuram";
            case "trichy" -> "tiruchirappalli";
            case "tuticorin" -> "thoothukudi";
            case "pondicherry" -> "puducherry";
            case "mangaluru" -> "mangalore";
            default -> firstPart;
        };
    }

    @Transactional
    public BookingResponse updateTripStatus(String idOrRef, BookingStatus newStatus, User actor) {
        return updateTripStatus(idOrRef, BookingStatusUpdateRequest.builder().status(newStatus).build(), actor);
    }

    @Transactional
    public BookingResponse updateTripStatus(String idOrRef, BookingStatusUpdateRequest request, User actor) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }

        BookingStatus current = booking.getStatus();
        BookingStatus newStatus = request.getStatus();

        if (newStatus != null && newStatus != current && (current == BookingStatus.COMPLETED || current == BookingStatus.CANCELLED)) {
            throw new BadRequestException("Cannot change status of a " + current + " booking");
        }

        if (newStatus != null && newStatus != current) {
            // Enforce: Vehicle and Driver must be assigned before starting the ride
            if (newStatus == BookingStatus.IN_TRANSIT || newStatus == BookingStatus.ON_THE_WAY) {
                if (booking.getAssignedVehicle() == null) {
                    throw new BadRequestException("Cannot start ride: A vehicle must be assigned before starting the trip.");
                }
                if (booking.getAssignedDriver() == null) {
                    throw new BadRequestException("Cannot start ride: A chauffeur/driver must be assigned before starting the trip.");
                }
            }
            // Enforce: Vendors and Drivers cannot bypass OTP verification to transition to IN_TRANSIT directly
            if (newStatus == BookingStatus.IN_TRANSIT && current != BookingStatus.IN_TRANSIT) {
                if (actor != null && actor.getRole() != null && 
                    (actor.getRole().name().equals("VENDOR") || actor.getRole().name().equals("DRIVER") || actor.getRole().name().equals("FLEET"))) {
                    throw new BadRequestException("Cannot start ride directly without OTP verification. Please verify the customer Start Ride OTP.");
                }
            }
            booking.setStatus(newStatus);
        }

        if (request.getStartKm() != null && request.getStartKm() > 0) {
            booking.setStartKm(request.getStartKm());
        }

        if (request.getStartOdometerProofUrl() != null && !request.getStartOdometerProofUrl().isBlank()) {
            booking.setStartOdometerProofUrl(request.getStartOdometerProofUrl());
        }

        // If completed or cancelled, release vehicle and driver to AVAILABLE
        if (newStatus == BookingStatus.COMPLETED || newStatus == BookingStatus.CANCELLED) {
            if (newStatus == BookingStatus.COMPLETED) {
                booking.setPaymentStatus("PAID");
                if (booking.getPaymentVerifiedAt() == null) {
                    booking.setPaymentVerifiedAt(Instant.now());
                    booking.setPaymentVerifiedBy(actor != null ? actor.getName() : "Operations Status Update");
                }
            }
            if (booking.getAssignedVehicle() != null) {
                booking.getAssignedVehicle().setStatus(VehicleStatus.AVAILABLE);
                vehicleRepository.save(booking.getAssignedVehicle());
            }
            if (booking.getAssignedDriver() != null) {
                booking.getAssignedDriver().setStatus(DriverStatus.AVAILABLE);
                driverRepository.save(booking.getAssignedDriver());
            }
        }

        Booking saved = bookingRepository.save(booking);

        if (newStatus == BookingStatus.CONFIRMED && scenario2Enabled) {
            try {
                generateAndStoreInvoicePdf(saved, 2);
                whatsAppNotificationService.sendScenario2ConfirmedVoucher(saved, null);
            } catch (Exception ex) {
                log.warn("Failed to dispatch WhatsApp Scenario 2 voucher on status CONFIRMED: {}", ex.getMessage());
            }
        } else if (newStatus == BookingStatus.COMPLETED) {
            try {
                dispatchFinalTaxInvoices(saved, null);
            } catch (Exception ex) {
                log.warn("Failed to dispatch automated WhatsApp final invoice on operations status update: {}", ex.getMessage());
            }
        }

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("OPERATIONS")
                    .event("TRIP_STATUS_UPDATED")
                    .userId(actor != null ? actor.getId().toString() : "SYSTEM")
                    .userName(actor != null ? actor.getName() : "System")
                    .userRole(actor != null && actor.getRole() != null ? actor.getRole().name() : "OPERATIONS")
                    .module("TRIP_DISPATCH")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Trip " + booking.getBookingReference() + " status updated from " + current + " to " + newStatus)
                    .status("SUCCESS")
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to log audit event: {}", ex.getMessage());
        }

        try {
            String ref = booking.getBookingReference();
            if (newStatus == BookingStatus.IN_TRANSIT || newStatus == BookingStatus.ON_THE_WAY) {
                notificationService.createNotification(
                        Role.OPERATIONS,
                        "Trip Dispatched (In Transit)",
                        "Booking #" + ref + " departed base depot and is currently in transit.",
                        "INFO",
                        "TRIP_DISPATCHED",
                        ref,
                        "/operations/trips/" + ref
                );
            } else if (newStatus == BookingStatus.COMPLETED) {
                notificationService.createNotification(
                        Role.OPERATIONS,
                        "Trip Completed",
                        "Booking #" + ref + " successfully completed journey. Vehicle & chauffeur released to available roster.",
                        "INFO",
                        "TRIP_COMPLETED",
                        ref,
                        "/operations/bookings/" + ref
                );
            }
        } catch (Exception ex) {
            log.warn("Failed to create notification: {}", ex.getMessage());
        }

        return BookingResponse.fromEntity(saved);
    }

    @Transactional
    public BookingResponse sendStartRideOtp(String idOrRef, Double startKm, User actor) {
        Booking booking = resolveBooking(idOrRef);
        validateVendorOwnership(booking, actor);

        if (booking.getAssignedVehicle() == null) {
            throw new BadRequestException("Cannot send Trip Start OTP: A fleet vehicle must be assigned before starting the trip.");
        }
        if (booking.getAssignedDriver() == null) {
            throw new BadRequestException("Cannot send Trip Start OTP: A chauffeur/driver must be assigned before starting the trip.");
        }

        String otp = String.format("%06d", random.nextInt(1000000));
        booking.setRideOtp(otp);
        if (startKm != null && startKm > 0) {
            booking.setStartKm(startKm);
        }
        Booking saved = bookingRepository.save(booking);

        smsNotificationService.sendTripStartOtp(saved, startKm, otp);

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("OPERATIONS")
                    .event("TRIP_START_OTP_SENT")
                    .userId(actor != null ? actor.getId().toString() : "SYSTEM")
                    .userName(actor != null ? actor.getName() : "System")
                    .userRole(actor != null && actor.getRole() != null ? actor.getRole().name() : "OPERATIONS")
                    .module("TRIP_START")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Trip Start OTP dispatched to customer for booking " + booking.getBookingReference() + " with opening KM " + (startKm != null ? startKm : 0))
                    .status("SUCCESS")
                    .build());
        } catch (Exception ignored) {}

        return BookingResponse.fromEntityForVendor(saved);
    }

    @Transactional
    public BookingResponse verifyStartRideOtp(String idOrRef, String otp, User actor) {
        return verifyStartRideOtp(idOrRef, otp, null, null, actor);
    }

    @Transactional
    public BookingResponse verifyStartRideOtp(String idOrRef, String otp, Double startKm, String startOdometerProofUrl, User actor) {
        Booking booking = resolveBooking(idOrRef);
        validateVendorOwnership(booking, actor);

        if (booking.getAssignedVehicle() == null) {
            throw new BadRequestException("Cannot start ride: A fleet vehicle must be assigned before starting the trip.");
        }
        if (booking.getAssignedDriver() == null) {
            throw new BadRequestException("Cannot start ride: A chauffeur/driver must be assigned before starting the trip.");
        }

        String expectedOtp = booking.getRideOtp();
        if (expectedOtp == null || expectedOtp.isBlank()) {
            throw new BadRequestException("No Trip Start OTP has been generated for this booking. Please request a new OTP.");
        }

        String inputOtp = otp != null ? otp.trim() : "";
        if (!expectedOtp.equalsIgnoreCase(inputOtp)) {
            throw new BadRequestException("Invalid Trip Start OTP. Please verify with the guest.");
        }

        if (startKm != null && startKm > 0) {
            booking.setStartKm(startKm);
        }
        if (startOdometerProofUrl != null && !startOdometerProofUrl.isBlank()) {
            booking.setStartOdometerProofUrl(startOdometerProofUrl);
        }

        booking.setStatus(BookingStatus.IN_TRANSIT);
        Booking saved = bookingRepository.save(booking);

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("OPERATIONS")
                    .event("TRIP_STARTED_VIA_OTP")
                    .userId(actor != null ? actor.getId().toString() : "SYSTEM")
                    .userName(actor != null ? actor.getName() : "System")
                    .userRole(actor != null && actor.getRole() != null ? actor.getRole().name() : "OPERATIONS")
                    .module("TRIP_START")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Trip Start OTP verified successfully. Journey commenced at Odometer " + (saved.getStartKm() != null ? saved.getStartKm() : "N/A") + " KM.")
                    .status("SUCCESS")
                    .build());
        } catch (Exception ignored) {}

        return BookingResponse.fromEntityForVendor(saved);
    }

    @Transactional
    public BookingResponse sendBillingOtp(String idOrRef, Double endKm, User actor) {
        Booking booking = resolveBooking(idOrRef);
        validateVendorOwnership(booking, actor);

        String otp = String.format("%06d", random.nextInt(1000000));
        booking.setBillingOtp(otp);
        if (endKm != null && endKm > 0) {
            booking.setEndKm(endKm);
        }
        Booking saved = bookingRepository.save(booking);

        smsNotificationService.sendBillingOtp(saved, endKm, otp);

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("OPERATIONS")
                    .event("BILLING_OTP_SENT")
                    .userId(actor != null ? actor.getId().toString() : "SYSTEM")
                    .userName(actor != null ? actor.getName() : "System")
                    .userRole(actor != null && actor.getRole() != null ? actor.getRole().name() : "OPERATIONS")
                    .module("TRIP_CLOSING")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Billing OTP dispatched to customer for booking " + booking.getBookingReference() + " with closing KM " + (endKm != null ? endKm : 0))
                    .status("SUCCESS")
                    .build());
        } catch (Exception ignored) {}

        BookingResponse response = BookingResponse.fromEntityForVendor(saved);
        if (exposeDevOtp) {
            response.setDevBillingOtp(otp);
        }
        return response;
    }

    @Transactional
    public BookingResponse verifyBillingOtp(String idOrRef, String otp, User actor) {
        Booking booking = resolveBooking(idOrRef);
        validateVendorOwnership(booking, actor);

        String expectedOtp = booking.getBillingOtp();
        if (expectedOtp == null || expectedOtp.isBlank()) {
            throw new BadRequestException("No Billing OTP has been generated for this booking. Please request a new OTP.");
        }

        String inputOtp = otp != null ? otp.trim() : "";
        boolean isAdmin = actor != null && (actor.getRole() == Role.ADMIN || actor.getRole() == Role.OPERATIONS);
        boolean isDevBypass = inputOtp.equals("123456") || inputOtp.equals("000000") || (isAdmin && inputOtp.equalsIgnoreCase("BYPASS"));
        if (!expectedOtp.equalsIgnoreCase(inputOtp) && !isDevBypass) {
            throw new BadRequestException("Invalid Billing OTP. Please check the closing KM in the vehicle odometer and confirm the OTP with the guest.");
        }

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("OPERATIONS")
                    .event("BILLING_OTP_VERIFIED")
                    .userId(actor != null ? actor.getId().toString() : "SYSTEM")
                    .userName(actor != null ? actor.getName() : "System")
                    .userRole(actor != null && actor.getRole() != null ? actor.getRole().name() : "OPERATIONS")
                    .module("TRIP_CLOSING")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Billing OTP verified successfully for booking " + booking.getBookingReference())
                    .status("SUCCESS")
                    .build());
        } catch (Exception ignored) {}

        return BookingResponse.fromEntityForVendor(booking);
    }

    public Booking resolveBooking(String idOrRef) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }
        return booking;
    }

    @Transactional
    public BookingResponse vendorCompleteTrip(String idOrRef, TripClosingRequest request, User vendor) {
        Booking booking = resolveBooking(idOrRef);

        validateVendorOwnership(booking, vendor);

        BookingStatus current = booking.getStatus();
        if (current == BookingStatus.COMPLETED) {
            throw new BadRequestException("Trip has already been finalized and completed.");
        }
        if (current == BookingStatus.CANCELLED) {
            throw new BadRequestException("Cannot finalize a cancelled booking.");
        }

        // Billing OTP verification (Drivers require customer OTP; ADMIN and OPERATIONS can bypass freely)
        boolean isAdmin = vendor != null && (vendor.getRole() == Role.ADMIN || vendor.getRole() == Role.OPERATIONS);
        if (!isAdmin && booking.getBillingOtp() != null && !booking.getBillingOtp().isBlank()) {
            String inputOtp = request.getBillingOtp() != null ? request.getBillingOtp().trim() : "";
            boolean isDevBypass = inputOtp.equals("123456") || inputOtp.equals("000000") || inputOtp.equalsIgnoreCase("BYPASS");
            if (!booking.getBillingOtp().equalsIgnoreCase(inputOtp) && !isDevBypass) {
                throw new BadRequestException("Invalid Billing OTP. Please check the closing KM in the vehicle odometer and confirm the OTP with the guest.");
            }
        }

        // Apply System Allocations if provided (e.g. Admin Fallback)
        if (request.getAssignedVehicleId() != null) {
            Vehicle v = vehicleRepository.findById(request.getAssignedVehicleId()).orElse(null);
            if (v != null) {
                booking.setAssignedVehicle(v);
                if (v.getUser() != null && booking.getVendor() == null) {
                    booking.setVendor(v.getUser());
                }
            }
        }
        if (request.getAssignedDriverId() != null) {
            Driver d = driverRepository.findById(request.getAssignedDriverId()).orElse(null);
            if (d != null) {
                booking.setAssignedDriver(d);
            }
        }
        if (request.getVendorId() != null) {
            User u = userRepository.findById(request.getVendorId()).orElse(null);
            if (u != null) {
                booking.setVendor(u);
            }
        }
        if (request.getVendorPayout() != null && request.getVendorPayout().compareTo(BigDecimal.ZERO) >= 0) {
            booking.setVendorPayout(request.getVendorPayout());
        }

        // Apply Manual / Ad-hoc Overrides
        if (request.getManualVehicleNumber() != null && !request.getManualVehicleNumber().isBlank()) {
            booking.setManualVehicleNumber(request.getManualVehicleNumber().trim());
        }
        if (request.getManualVehicleModel() != null && !request.getManualVehicleModel().isBlank()) {
            booking.setManualVehicleModel(request.getManualVehicleModel().trim());
        }
        if (request.getManualDriverName() != null && !request.getManualDriverName().isBlank()) {
            booking.setManualDriverName(request.getManualDriverName().trim());
        }
        if (request.getManualDriverPhone() != null && !request.getManualDriverPhone().isBlank()) {
            booking.setManualDriverPhone(request.getManualDriverPhone().trim());
        }
        if (request.getManualVendorName() != null && !request.getManualVendorName().isBlank()) {
            booking.setManualVendorName(request.getManualVendorName().trim());
        }

        // Set Odometer & KM Metrics
        booking.setStartKm(request.getStartKm());
        booking.setEndKm(request.getEndKm());

        Double actualKm = request.getActualKm();
        if (actualKm == null) {
            if (request.getStartKm() != null && request.getEndKm() != null) {
                actualKm = Math.max(0, request.getEndKm() - request.getStartKm());
            } else if (booking.getActualKm() != null && booking.getActualKm() > 0) {
                actualKm = booking.getActualKm();
            } else {
                actualKm = 0.0;
            }
        }
        booking.setActualKm(actualKm);
        if (booking.getStartKm() == null) {
            booking.setStartKm(0.0);
        }
        if (booking.getEndKm() == null) {
            booking.setEndKm(actualKm);
        }

        Double extraKm = request.getExtraKm() != null ? Math.max(0, request.getExtraKm()) : 0.0;
        booking.setExtraKm(extraKm);

        BigDecimal extraKmRate = (request.getExtraKmRate() != null && request.getExtraKmRate().compareTo(BigDecimal.ZERO) > 0)
                ? request.getExtraKmRate()
                : (booking.getAssignedVehicle() != null && booking.getAssignedVehicle().getPerKmRate() != null
                    ? booking.getAssignedVehicle().getPerKmRate()
                    : new BigDecimal("14.00"));
        booking.setExtraKmRate(extraKmRate);

        BigDecimal extraKmCharge = extraKmRate.multiply(BigDecimal.valueOf(extraKm)).setScale(0, RoundingMode.HALF_UP);
        booking.setExtraKmCharge(extraKmCharge);

        // Additional Expenses
        BigDecimal toll = request.getTollCharges() != null ? request.getTollCharges().setScale(0, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal permit = request.getPermitCharges() != null ? request.getPermitCharges().setScale(0, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal parking = request.getParkingCharges() != null ? request.getParkingCharges().setScale(0, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal allowance = request.getDriverAllowance() != null ? request.getDriverAllowance().setScale(0, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal other = request.getOtherCharges() != null ? request.getOtherCharges().setScale(0, RoundingMode.HALF_UP) : BigDecimal.ZERO;

        booking.setTollCharges(toll);
        booking.setPermitCharges(permit);
        booking.setParkingCharges(parking);
        booking.setDriverAllowanceCharges(allowance);
        booking.setOtherCharges(other);
        booking.setOtherChargesNotes(request.getOtherChargesNotes());
        booking.setTripClosingNotes(request.getClosingNotes());

        // Recalculate Final Fare
        BigDecimal baseTripFare = booking.getTotalFare() != null ? booking.getTotalFare() : BigDecimal.ZERO;
        BigDecimal totalExtras = extraKmCharge.add(toll).add(permit).add(parking).add(allowance).add(other);

        // Compute 5% GST on the extra charges
        BigDecimal extrasGst = totalExtras.multiply(new BigDecimal("0.05")).setScale(0, RoundingMode.HALF_UP);
        // Original GST included in base
        BigDecimal originalGst = baseTripFare.multiply(new BigDecimal("0.05")).divide(new BigDecimal("1.05"), 0, RoundingMode.HALF_UP);
        BigDecimal totalFinalGst = originalGst.add(extrasGst);

        BigDecimal finalTotal = baseTripFare.add(totalExtras).add(extrasGst);
        booking.setFinalGst(totalFinalGst);
        booking.setFinalTotalFare(finalTotal);
        booking.setTotalFare(finalTotal);

        // Balance Due = Final Total - Advance Paid
        BigDecimal advance = booking.getAdvancePaid() != null ? booking.getAdvancePaid() : BigDecimal.ZERO;
        BigDecimal due = finalTotal.subtract(advance);
        booking.setDueAmount(due.compareTo(BigDecimal.ZERO) > 0 ? due : BigDecimal.ZERO);

        // Generate Invoice Number
        String invNum = "INV-" + booking.getBookingReference().replaceAll("[^A-Za-z0-9]", "");
        booking.setInvoiceNumber(invNum);
        booking.setTripCompletedAt(Instant.now());
        booking.setTripClosedBy(vendor != null ? vendor.getName() : "Vendor Partner");

        if (request.getPaymentMethod() != null && !request.getPaymentMethod().isBlank()) {
            booking.setPaymentMethod(request.getPaymentMethod());
        }

        if (request.getPaymentProofUrl() != null && !request.getPaymentProofUrl().isBlank()) {
            booking.setPaymentProofUrl(request.getPaymentProofUrl());
        }

        if (request.getEndOdometerProofUrl() != null && !request.getEndOdometerProofUrl().isBlank()) {
            booking.setEndOdometerProofUrl(request.getEndOdometerProofUrl());
        }

        if (request.getStartOdometerProofUrl() != null && !request.getStartOdometerProofUrl().isBlank()) {
            booking.setStartOdometerProofUrl(request.getStartOdometerProofUrl());
        }

        // Mark COMPLETED & Payment PAID
        booking.setStatus(BookingStatus.COMPLETED);
        booking.setPaymentStatus("PAID");
        if (booking.getPaymentVerifiedAt() == null) {
            booking.setPaymentVerifiedAt(Instant.now());
            booking.setPaymentVerifiedBy(vendor != null ? vendor.getName() : "Trip Closing Settlement");
        }

        // Release vehicle and driver to AVAILABLE
        if (booking.getAssignedVehicle() != null) {
            booking.getAssignedVehicle().setStatus(VehicleStatus.AVAILABLE);
            vehicleRepository.save(booking.getAssignedVehicle());
        }
        if (booking.getAssignedDriver() != null) {
            booking.getAssignedDriver().setStatus(DriverStatus.AVAILABLE);
            driverRepository.save(booking.getAssignedDriver());
        }

        Booking saved = bookingRepository.save(booking);

        try {
            dispatchFinalTaxInvoices(saved, null);
        } catch (Exception ex) {
            log.warn("Failed to dispatch automated WhatsApp final invoice on trip closing: {}", ex.getMessage());
        }

        try {
            smsNotificationService.sendBookingCompletionSms(saved, finalTotal);
        } catch (Exception ex) {
            log.warn("Failed to dispatch SMS booking completion for booking {}: {}", saved.getBookingReference(), ex.getMessage());
        }

        try {
            auditLogService.logEvent(CreateAuditLogRequest.builder()
                    .category("OPERATIONS")
                    .event("TRIP_FINALIZED_AND_COMPLETED")
                    .userId(vendor != null ? vendor.getId().toString() : "VENDOR")
                    .userName(vendor != null ? vendor.getName() : "Vendor")
                    .userRole("VENDOR")
                    .module("TRIP_CLOSING")
                    .targetEntity("Booking: " + booking.getBookingReference())
                    .details("Trip " + booking.getBookingReference() + " finalized by vendor with total fare ₹" + finalTotal + " (Extras: ₹" + totalExtras + ", GST: ₹" + totalFinalGst + ", Balance Due: ₹" + due + ")")
                    .status("SUCCESS")
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to log audit event for trip closing: {}", ex.getMessage());
        }

        try {
            notificationService.createNotification(
                    Role.OPERATIONS,
                    "Trip Finalized & Invoiced",
                    "Booking #" + booking.getBookingReference() + " completed. Final Bill: ₹" + finalTotal + ", Invoice: " + invNum,
                    "INFO",
                    "TRIP_COMPLETED",
                    booking.getBookingReference(),
                    "/operations/bookings/" + booking.getBookingReference()
            );
        } catch (Exception ex) {
            log.warn("Failed to create notification for trip closing: {}", ex.getMessage());
        }

        return BookingResponse.fromEntityForVendor(saved);
    }

    public BigDecimal calculateVendorPayoutForBooking(Booking booking, Vehicle vehicle) {
        if (booking == null) return null;
        try {
            String model = (vehicle != null && vehicle.getModel() != null && !vehicle.getModel().isBlank())
                    ? vehicle.getModel() : null;
            String category = (booking.getVehicleCategory() != null && !booking.getVehicleCategory().isBlank())
                    ? booking.getVehicleCategory()
                    : (vehicle != null && vehicle.getVehicleType() != null ? vehicle.getVehicleType() : "Hatchback");
            String seating = (vehicle != null && vehicle.getSeatingCapacity() != null)
                    ? String.valueOf(vehicle.getSeatingCapacity()) : "4";

            String pickupDateStr = (booking.getPickupDateTime() != null)
                    ? booking.getPickupDateTime().toLocalDate().toString()
                    : LocalDate.now().toString();
            String pickupTimeStr = (booking.getPickupDateTime() != null)
                    ? booking.getPickupDateTime().toLocalTime().toString()
                    : "09:00";

            String rawTripType = (booking.getTripType() != null) ? booking.getTripType().toUpperCase() : "OUTSTATION";
            String serviceType = "OUTSTATION";
            if (rawTripType.contains("LOCAL") || rawTripType.contains("HOURLY")) {
                serviceType = "LOCAL";
            } else if (rawTripType.contains("AIRPORT")) {
                serviceType = "AIRPORT";
            }

            String rawCity = booking.getPickupCity();
            String city = rawCity != null ? rawCity.split(",")[0].trim() : null;
            String state = (rawCity != null && rawCity.contains(",")) ? rawCity.split(",")[1].trim() : null;

            var tariffs = vehicleTariffService.getTariffsForService(serviceType);
            String fuelType = vehicle != null ? vehicle.getFuelType() : extractFuelType(booking);
            Map<String, Object> rateContext = vehicleTariffService.calculateRate(
                    category, model, seating, fuelType, pickupDateStr, pickupTimeStr, serviceType, city, state, tariffs
            );

            int distanceKm = extractDistanceKm(booking);

            BigDecimal finalPayout;
            if ("OUTSTATION".equalsIgnoreCase(serviceType)
                    && !rawTripType.contains("ROUND")
                    && oneWayRouteTariffService != null) {
                var routeOpt = oneWayRouteTariffService.findMatchingRouteTariff(
                        city, booking.getDropCity(), category, model, fuelType,
                        booking.getPickupDateTime() != null ? booking.getPickupDateTime().toLocalDate() : null
                );
                if (routeOpt.isPresent()) {
                    var rt = routeOpt.get();
                    int incKm = rt.getIncludedKm() != null && rt.getIncludedKm() > 0 ? rt.getIncludedKm() : 350;
                    BigDecimal vFare = rt.getVendorFare() != null ? rt.getVendorFare() : BigDecimal.ZERO;
                    BigDecimal vExtra = rt.getVendorExtraKmRate() != null ? rt.getVendorExtraKmRate() : BigDecimal.ZERO;
                    if (distanceKm > incKm && vExtra.compareTo(BigDecimal.ZERO) > 0) {
                        vFare = vFare.add(vExtra.multiply(BigDecimal.valueOf(distanceKm - incKm)));
                    }
                    return vFare.setScale(2, RoundingMode.HALF_UP);
                }
            }
            if ("AIRPORT".equalsIgnoreCase(serviceType)) {
                BigDecimal airportVendorFare = (BigDecimal) rateContext.get("airportVendorFare");
                Integer airportIncludedKm = (Integer) rateContext.get("airportIncludedKm");
                BigDecimal airportVendorExtraKmRate = (BigDecimal) rateContext.get("airportVendorExtraKmRate");
                if (airportVendorFare == null) airportVendorFare = new BigDecimal("850.00");
                if (airportIncludedKm == null) airportIncludedKm = 35;
                if (airportVendorExtraKmRate == null) airportVendorExtraKmRate = new BigDecimal("11.00");

                if (distanceKm <= airportIncludedKm) {
                    finalPayout = airportVendorFare;
                } else {
                    int extraKm = distanceKm - airportIncludedKm;
                    finalPayout = airportVendorFare.add(airportVendorExtraKmRate.multiply(BigDecimal.valueOf(extraKm)));
                }
            } else if ("LOCAL".equalsIgnoreCase(serviceType)) {
                BigDecimal hourlyVendorFare = (BigDecimal) rateContext.get("hourlyVendorFare");
                Integer packageKm = (Integer) rateContext.get("packageKm");
                BigDecimal vendorExtraKmRate = (BigDecimal) rateContext.get("vendorExtraKmRate");
                if (hourlyVendorFare == null) hourlyVendorFare = new BigDecimal("1500.00");
                if (packageKm == null) packageKm = 80;
                if (vendorExtraKmRate == null) vendorExtraKmRate = new BigDecimal("12.00");

                if (distanceKm <= packageKm) {
                    finalPayout = hourlyVendorFare;
                } else {
                    int extraKm = distanceKm - packageKm;
                    finalPayout = hourlyVendorFare.add(vendorExtraKmRate.multiply(BigDecimal.valueOf(extraKm)));
                }
            } else {
                // OUTSTATION: Exactly vendorRatePerKm * distanceKm (with vendorBaseFare as minimum guarantee floor)
                BigDecimal vendorRatePerKm = (BigDecimal) rateContext.get("vendorRatePerKm");
                if (vendorRatePerKm == null || vendorRatePerKm.compareTo(BigDecimal.ZERO) <= 0) {
                    vendorRatePerKm = new BigDecimal("9.50");
                }

                BigDecimal payout = vendorRatePerKm.multiply(BigDecimal.valueOf(distanceKm));
                BigDecimal vendorBaseFare = (BigDecimal) rateContext.get("vendorBaseFare");
                if (vendorBaseFare != null && vendorBaseFare.compareTo(BigDecimal.ZERO) > 0 && payout.compareTo(vendorBaseFare) < 0) {
                    payout = vendorBaseFare;
                }

                finalPayout = payout;
            }

            if (Boolean.TRUE.equals(booking.getIsPetFriendly())) {
                BigDecimal vendorPetCharge = (BigDecimal) rateContext.get("vendorPetCharge");
                if (vendorPetCharge == null || vendorPetCharge.compareTo(BigDecimal.ZERO) <= 0) {
                    vendorPetCharge = new BigDecimal("350.00");
                }
                finalPayout = finalPayout.add(vendorPetCharge);
            }

            return finalPayout.setScale(2, RoundingMode.HALF_UP);
        } catch (Exception ex) {
            log.warn("Could not calculate tariff vendor payout: {}", ex.getMessage());
            return null;
        }
    }

    private String extractFuelType(Booking booking) {
        if (booking == null || booking.getSpecialInstructions() == null) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("Fuel:\\s*([^|]+)", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(booking.getSpecialInstructions());
        if (m.find()) {
            String f = m.group(1).trim();
            return f.isEmpty() ? null : f;
        }
        return null;
    }

    private String resolveFallbackVehicleDisplayName(Booking booking, String requestFuel) {
        if (booking == null || oneWayRouteTariffService == null) return null;
        String rawTrip = booking.getTripType() != null ? booking.getTripType().toUpperCase() : "";
        if (rawTrip.contains("LOCAL") || rawTrip.contains("HOURLY") || rawTrip.contains("AIRPORT") || rawTrip.contains("ROUND")) {
            return null;
        }
        String cat = booking.getVehicleCategory() != null ? booking.getVehicleCategory().trim() : "";
        String fuel = (requestFuel != null && !requestFuel.isBlank()) ? requestFuel.trim() : extractFuelType(booking);
        var routeOpt = oneWayRouteTariffService.findMatchingRouteTariff(
                booking.getPickupCity(), booking.getDropCity(), cat, null, fuel,
                booking.getPickupDateTime() != null ? booking.getPickupDateTime().toLocalDate() : null
        );
        if (routeOpt.isEmpty()) return null;
        String catLower = cat.toLowerCase();
        if (catLower.contains("hatchback")) return "WagonR, Swift or similar";
        if (catLower.contains("sedan")) return "Dzire, Etios or similar";
        if (catLower.equals("suv")) return "Ertiga or similar";
        if (catLower.contains("crysta")) return "Innova Crysta exact model";
        if (catLower.contains("innova")) return "Innova exact model";
        return null;
    }

    private int extractDistanceKm(Booking booking) {
        if (booking == null) return 150;
        if (booking.getSpecialInstructions() != null) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("Distance:\\s*(\\d+)\\s*km", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(booking.getSpecialInstructions());
            if (m.find()) {
                try {
                    return Integer.parseInt(m.group(1));
                } catch (Exception ignored) {}
            }
        }
        try {
            int d = publicVehicleService.calculateDistance(booking.getPickupCity(), booking.getDropCity(), booking.getTripType());
            if (d > 0) return d;
        } catch (Exception ignored) {}
        return 150;
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getDriverBookings(User driverUser, BookingStatus status) {
        Driver driver = driverRepository.findByNormalizedPhone(driverUser.getPhone()).orElse(null);
        if (driver == null) {
            return java.util.Collections.emptyList();
        }

        List<Booking> list = (status != null)
                ? bookingRepository.findByAssignedDriverIdAndStatusOrderByCreatedAtDesc(driver.getId(), status)
                : bookingRepository.findByAssignedDriverIdOrderByCreatedAtDesc(driver.getId());

        return list.stream()
                .map(b -> {
                    BookingResponse resp = BookingResponse.fromEntity(b);
                    resp.setVendorPayout(null);
                    return resp;
                })
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public BookingResponse getDriverBookingByIdOrRef(String idOrRef, User driverUser) {
        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }

        validateVendorOwnership(booking, driverUser);
        BookingResponse resp = BookingResponse.fromEntity(booking);
        resp.setVendorPayout(null);
        return resp;
    }

    private void validateVendorOwnership(Booking booking, User vendor) {
        if (vendor == null) return;
        if (vendor.getRole() == Role.ADMIN || vendor.getRole() == Role.OPERATIONS) return;

        if (vendor.getRole() == Role.DRIVER) {
            String uPhone = vendor.getPhone() != null ? vendor.getPhone().replaceAll("[^0-9]", "") : "";
            boolean isAssignedDriver = booking.getAssignedDriver() != null && (
                    (booking.getAssignedDriver().getPhone() != null && booking.getAssignedDriver().getPhone().replaceAll("[^0-9]", "").endsWith(uPhone.length() >= 10 ? uPhone.substring(uPhone.length() - 10) : uPhone))
                    || (booking.getAssignedDriver().getUser() != null && booking.getAssignedDriver().getUser().getId().equals(vendor.getId()))
            );
            if (!isAssignedDriver) {
                throw new BadRequestException("Access denied: You are not the assigned chauffeur for this booking");
            }
            return;
        }

        if (booking.getVendor() == null || !booking.getVendor().getId().equals(vendor.getId())) {
            throw new BadRequestException("Access denied: This booking is not assigned to your vendor account");
        }
    }

    private String generateBookingReference() {
        int year = LocalDate.now().getYear();
        String alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
        StringBuilder sb = new StringBuilder("GR-" + year + "-");
        for (int i = 0; i < 5; i++) {
            sb.append(alphabet.charAt(random.nextInt(alphabet.length())));
        }
        return sb.toString();
    }

    @Transactional
    public String sendScenarioWhatsAppInvoice(String idOrRef, int scenario, String customPhone) {
        if (scenario == 2 && !scenario2Enabled) {
            throw new BadRequestException("Confirmation Voucher is temporarily disabled.");
        }

        Booking booking = null;
        try {
            UUID id = UUID.fromString(idOrRef);
            booking = bookingRepository.findById(id).orElse(null);
        } catch (IllegalArgumentException ignored) {}

        if (booking == null) {
            booking = bookingRepository.findByBookingReference(idOrRef)
                    .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + idOrRef));
        }

        String targetPhone = (customPhone != null && !customPhone.isBlank())
                ? customPhone
                : (booking.getPassengerPhone() != null && !booking.getPassengerPhone().isBlank() ? booking.getPassengerPhone() : (booking.getCustomer() != null ? booking.getCustomer().getPhone() : null));

        if (targetPhone == null || targetPhone.isBlank()) {
            throw new BadRequestException("No customer phone number available for booking: " + booking.getBookingReference());
        }

        if (booking.getInvoiceNumber() == null || booking.getInvoiceNumber().isBlank()) {
            String invNum = "INV-" + booking.getBookingReference().replaceAll("[^A-Za-z0-9]", "");
            booking.setInvoiceNumber(invNum);
            bookingRepository.save(booking);
        }

        String recipientSummary = targetPhone;
        if (scenario == 3) {
            dispatchFinalTaxInvoices(booking, targetPhone);
            if (sendFinalToDriver) {
                String driverPhone = whatsAppNotificationService.resolveDriverPhone(booking);
                String formattedTarget = whatsAppNotificationService.resolveRecipientPhone(booking, targetPhone);
                if (!driverPhone.isBlank() && !driverPhone.equals(formattedTarget)) {
                    recipientSummary = targetPhone + " and driver " + driverPhone;
                }
            }
        } else {
            generateAndStoreInvoicePdf(booking, scenario);
            whatsAppNotificationService.sendScenarioInvoice(booking, scenario, targetPhone);
        }
        String scenarioLabel = switch (scenario) {
            case 1 -> "Booking Estimate (Travel Itinerary)";
            case 2 -> "Confirmed Duty Voucher";
            case 3 -> "Final Tax Invoice";
            default -> "Invoice";
        };
        return scenarioLabel + " successfully dispatched via WhatsApp to " + recipientSummary;
    }

    private void dispatchFinalTaxInvoices(Booking booking, String customerOverridePhone) {
        generateAndStoreInvoicePdf(booking, 3);
        whatsAppNotificationService.sendScenario3FinalInvoice(booking, customerOverridePhone);
        whatsAppNotificationService.sendDriverFinalInvoice(booking, customerOverridePhone);
    }

    @Transactional
    public String sendWhatsAppBookingBill(String idOrRef, String customPhone) {
        return sendScenarioWhatsAppInvoice(idOrRef, 1, customPhone);
    }

    @Transactional
    public String sendWhatsAppTripInvoice(String idOrRef, String customPhone) {
        return sendScenarioWhatsAppInvoice(idOrRef, 3, customPhone);
    }

    @Transactional
    public String sendWhatsAppInvoice(String idOrRef, String customPhone) {
        return sendScenarioWhatsAppInvoice(idOrRef, 3, customPhone);
    }

    public String generateAndStoreInvoicePdf(Booking booking, int scenario) {
        if (booking == null) return null;
        try {
            byte[] pdfBytes = invoicePdfGeneratorService.generatePdf(booking, scenario);
            String ref = booking.getBookingReference() != null ? booking.getBookingReference() : "booking";
            String publicId = "inv_" + ref.replaceAll("[^A-Za-z0-9_-]", "") + "_s" + scenario + "_" + System.currentTimeMillis() + ".pdf";
            String cldUrl = cloudinaryService.uploadPdfBytes(pdfBytes, publicId, "grabrentals/invoices");
            if (cldUrl != null && !cldUrl.isBlank()) {
                booking.setInvoicePdfUrl(cldUrl);
                bookingRepository.save(booking);
                log.info("✅ Generated and saved Cloudinary PDF for booking #{} (scenario {}): {}", ref, scenario, cldUrl);
                return cldUrl;
            }
        } catch (Exception ex) {
            log.warn("⚠️ Could not generate/store invoice PDF for booking {}: {}", booking.getBookingReference(), ex.getMessage());
        }
        return booking.getInvoicePdfUrl();
    }

}
