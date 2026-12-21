package com.grabrentals.customer.dto;

import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.user.entity.User;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BookingResponse {

    private UUID id;
    private String bookingReference;
    private UUID customerId;
    private String customerName;
    private String customerPhone;
    private String customerEmail;

    // Vendor details
    private UUID vendorId;
    private String vendorBusinessName;
    private String vendorName;
    private String vendorPhone;

    // Vehicle details
    private UUID vehicleId;
    private String vehicleModel;
    private String vehicleDisplayName;
    private String vehicleNumber;
    private String vehicleType;

    // Driver details
    private UUID driverId;
    private String driverName;
    private String driverPhone;

    // Manual / Ad-Hoc Overrides
    private String manualVehicleNumber;
    private String manualVehicleModel;
    private String manualDriverName;
    private String manualDriverPhone;
    private String manualVendorName;

    // Trip details
    private String tripType;
    private String pickupCity;
    private String dropCity;
    private String stops;
    private String pickupAddress;
    private Double pickupLat;
    private Double pickupLng;
    private String pickupDoorNo;
    private String pickupStreet;
    private String pickupArea;
    private String pickupLandmark;
    private String pickupPincode;
    private String dropAddress;
    private String dropPincode;
    private LocalDateTime pickupDateTime;
    private LocalDateTime returnDateTime;
    private String vehicleCategory;
    private Integer passengerCount;
    private String passengerName;
    private String passengerPhone;

    // Financials
    private BigDecimal totalFare;
    private BigDecimal vendorPayout;
    private BigDecimal advancePaid;
    private BigDecimal dueAmount;
    private String paymentStatus;
    private String paymentMethod;
    private String paymentProofUrl;
    private String paymentUtrNumber;
    private Instant paymentVerifiedAt;
    private String paymentVerifiedBy;
    private String paymentRejectionReason;
    private String razorpayOrderId;
    private String razorpayPaymentId;
    private String razorpaySignature;
    private String couponCode;
    private BigDecimal couponDiscount;
    private Boolean isPetFriendly;
    private String petType;
    private Integer petCount;
    private BigDecimal petCharge;
    private BigDecimal vendorPetPayout;

    // Workflow status
    private BookingStatus status;
    private String specialInstructions;
    private String vendorDeclineReason;
    private String rideOtp;
    private String billingOtp;
    private String devBillingOtp;

    // Multi-vendor broadcast & acceptance tracking
    private String vendorAcceptanceStatus; // OPEN, ACCEPTED, DECLINED, ASSIGNED
    private Integer acceptedVendorCount;
    private java.util.List<VendorAcceptanceItem> vendorAcceptances;

    private Instant createdAt;
    private Instant updatedAt;

    // Trip Closing & Invoice Details
    private Double startKm;
    private Double endKm;
    private Double actualKm;
    private Double extraKm;
    private BigDecimal extraKmRate;
    private BigDecimal extraKmCharge;
    private BigDecimal tollCharges;
    private BigDecimal permitCharges;
    private BigDecimal parkingCharges;
    private BigDecimal driverAllowanceCharges;
    private BigDecimal otherCharges;
    private String otherChargesNotes;
    private String tripClosingNotes;
    private BigDecimal finalGst;
    private BigDecimal finalTotalFare;
    private String invoiceNumber;
    private String invoicePdfUrl;
    private Instant tripCompletedAt;
    private String tripClosedBy;
    private String endOdometerProofUrl;
    private String startOdometerProofUrl;

    // Customer Booked Route Distance
    private Integer distanceKm;
    private Integer rentalDays;
    private java.util.List<BookingAddonItem> addons;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VendorVehicleOption {
        private UUID id;
        private String model;
        private String vehicleType;
        private String registrationNumber;
        private Integer seatingCapacity;
        private String fuelType;
        private String status;
        private String currentLocation;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VendorAcceptanceItem {
        private UUID id;
        private UUID vendorId;
        private String vendorName;
        private String vendorBusinessName;
        private String vendorPhone;
        private String vendorCity;
        private UUID vehicleId;
        private UUID driverId;
        private String status;
        private String notes;
        private Instant acceptedAt;
        private java.util.List<VendorVehicleOption> matchingVehicles;
    }

    public static BookingResponse fromEntity(Booking b) {
        if (b == null) return null;

        // Extract customer-side route distance from special_instructions or actual_km
        Integer dist = null;
        Integer days = null;
        BigDecimal extractedRate = b.getExtraKmRate();
        if (b.getSpecialInstructions() != null) {
            java.util.regex.Matcher mDist = java.util.regex.Pattern.compile("Distance:\\s*(\\d+(\\.\\d+)?)\\s*km", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(b.getSpecialInstructions());
            if (mDist.find()) {
                try {
                    dist = (int) Math.round(Double.parseDouble(mDist.group(1)));
                } catch (Exception ignored) {}
            }

            java.util.regex.Matcher mDays = java.util.regex.Pattern.compile("(?:Rental Days:\\s*|\\()(\\d+)\\s*Days?", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(b.getSpecialInstructions());
            if (mDays.find()) {
                try {
                    days = Integer.parseInt(mDays.group(1));
                } catch (Exception ignored) {}
            }

            if (extractedRate == null) {
                java.util.regex.Matcher mRate = java.util.regex.Pattern.compile("Rate:\\s*₹?(\\d+(\\.\\d+)?)", java.util.regex.Pattern.CASE_INSENSITIVE)
                        .matcher(b.getSpecialInstructions());
                if (mRate.find()) {
                    try {
                        extractedRate = new BigDecimal(mRate.group(1));
                    } catch (Exception ignored) {}
                }
            }
        }
        if (dist == null && b.getActualKm() != null && b.getActualKm() > 0) {
            dist = (int) Math.round(b.getActualKm());
        }

        if (days == null && b.getDropAddress() != null) {
            java.util.regex.Matcher dm = java.util.regex.Pattern.compile("(\\d+)\\s*Days?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(b.getDropAddress());
            if (dm.find()) {
                try {
                    days = Integer.parseInt(dm.group(1));
                } catch (Exception ignored) {}
            }
        }
        if (days == null && b.getReturnDateTime() != null && b.getPickupDateTime() != null) {
            long diffDays = java.time.temporal.ChronoUnit.DAYS.between(b.getPickupDateTime().toLocalDate(), b.getReturnDateTime().toLocalDate());
            if (diffDays > 0) {
                days = (int) diffDays;
            }
        }
        if (days == null || days < 1) {
            days = 1;
        }

        String resolvedPaymentStatus = b.getPaymentStatus();
        if (b.getStatus() == BookingStatus.COMPLETED) {
            if ("UNDER_REVIEW".equalsIgnoreCase(resolvedPaymentStatus) || resolvedPaymentStatus == null || "PENDING".equalsIgnoreCase(resolvedPaymentStatus)) {
                resolvedPaymentStatus = "PAID";
            }
        }

        BookingResponseBuilder builder = BookingResponse.builder()
                .id(b.getId())
                .distanceKm(dist)
                .rentalDays(days)
                .extraKmRate(extractedRate)
                .bookingReference(b.getBookingReference())
                .customerId(b.getCustomer() != null ? b.getCustomer().getId() : null)
                .customerName(b.getCustomer() != null ? b.getCustomer().getName() : b.getPassengerName())
                .customerPhone(b.getCustomer() != null ? b.getCustomer().getPhone() : b.getPassengerPhone())
                .customerEmail(b.getCustomer() != null ? b.getCustomer().getEmail() : null)
                .tripType(b.getTripType())
                .pickupCity(b.getPickupCity())
                .dropCity(b.getDropCity())
                .stops(b.getStops())
                .pickupAddress(b.getPickupAddress())
                .pickupLat(b.getPickupLat())
                .pickupLng(b.getPickupLng())
                .pickupDoorNo(b.getPickupDoorNo())
                .pickupStreet(b.getPickupStreet())
                .pickupArea(b.getPickupArea())
                .pickupLandmark(b.getPickupLandmark())
                .pickupPincode(b.getPickupPincode())
                .dropAddress(b.getDropAddress())
                .dropPincode(b.getDropPincode())
                .pickupDateTime(b.getPickupDateTime())
                .returnDateTime(b.getReturnDateTime())
                .vehicleCategory(b.getVehicleCategory())
                .passengerCount(b.getPassengerCount())
                .passengerName(b.getPassengerName())
                .passengerPhone(b.getPassengerPhone())
                .totalFare(b.getTotalFare())
                .vendorPayout(b.getVendorPayout())
                .advancePaid(b.getAdvancePaid())
                .dueAmount(b.getDueAmount())
                .paymentStatus(resolvedPaymentStatus)
                .paymentMethod(b.getPaymentMethod())
                .paymentProofUrl(b.getPaymentProofUrl())
                .paymentUtrNumber(b.getPaymentUtrNumber())
                .paymentVerifiedAt(b.getPaymentVerifiedAt())
                .paymentVerifiedBy(b.getPaymentVerifiedBy())
                .paymentRejectionReason(b.getPaymentRejectionReason())
                .razorpayOrderId(b.getRazorpayOrderId())
                .razorpayPaymentId(b.getRazorpayPaymentId())
                .razorpaySignature(b.getRazorpaySignature())
                .couponCode(b.getCouponCode())
                .couponDiscount(b.getCouponDiscount())
                .isPetFriendly(b.getIsPetFriendly())
                .petType(b.getPetType())
                .petCount(b.getPetCount())
                .petCharge(b.getPetCharge())
                .vendorPetPayout(b.getVendorPetPayout())
                .status(b.getStatus())
                .specialInstructions(b.getSpecialInstructions())
                .vendorDeclineReason(b.getVendorDeclineReason())
                .startKm(b.getStartKm())
                .endKm(b.getEndKm())
                .actualKm(b.getActualKm())
                .extraKm(b.getExtraKm())
                .extraKmRate(b.getExtraKmRate())
                .extraKmCharge(b.getExtraKmCharge())
                .tollCharges(b.getTollCharges())
                .permitCharges(b.getPermitCharges())
                .parkingCharges(b.getParkingCharges())
                .driverAllowanceCharges(b.getDriverAllowanceCharges())
                .otherCharges(b.getOtherCharges())
                .otherChargesNotes(b.getOtherChargesNotes())
                .tripClosingNotes(b.getTripClosingNotes())
                .finalGst(b.getFinalGst())
                .finalTotalFare(b.getFinalTotalFare())
                .invoiceNumber(b.getInvoiceNumber())
                .invoicePdfUrl(b.getInvoicePdfUrl())
                .tripCompletedAt(b.getTripCompletedAt())
                .tripClosedBy(b.getTripClosedBy())
                .endOdometerProofUrl(b.getEndOdometerProofUrl())
                .startOdometerProofUrl(b.getStartOdometerProofUrl())
                .createdAt(b.getCreatedAt())
                .updatedAt(b.getUpdatedAt());

        // Vendor
        User vendor = b.getVendor();
        if (vendor == null && b.getAssignedVehicle() != null && b.getAssignedVehicle().getUser() != null) {
            vendor = b.getAssignedVehicle().getUser();
        }
        if (vendor != null) {
            String vPhone = (vendor.getPhone() != null && !vendor.getPhone().isBlank()) 
                    ? vendor.getPhone() 
                    : vendor.getAlternatePhone();
            builder.vendorId(vendor.getId())
                   .vendorBusinessName(vendor.getBusinessName() != null ? vendor.getBusinessName() : vendor.getName())
                   .vendorName(vendor.getName())
                   .vendorPhone(vPhone);
        } else if (b.getManualVendorName() != null && !b.getManualVendorName().isBlank()) {
            builder.vendorName(b.getManualVendorName())
                   .vendorBusinessName(b.getManualVendorName());
        }

        // Vehicle
        if (b.getAssignedVehicle() != null) {
            builder.vehicleId(b.getAssignedVehicle().getId())
                   .vehicleModel(b.getAssignedVehicle().getModel())
                   .vehicleNumber(b.getAssignedVehicle().getVehicleNumber())
                   .vehicleType(b.getAssignedVehicle().getVehicleType());
        } else if (b.getManualVehicleNumber() != null && !b.getManualVehicleNumber().isBlank()) {
            builder.vehicleNumber(b.getManualVehicleNumber())
                   .vehicleModel(b.getManualVehicleModel() != null ? b.getManualVehicleModel() : b.getVehicleCategory())
                   .vehicleType(b.getVehicleCategory());
        }

        // Driver
        if (b.getAssignedDriver() != null) {
            builder.driverId(b.getAssignedDriver().getId())
                   .driverName(b.getAssignedDriver().getName())
                   .driverPhone(b.getAssignedDriver().getPhone());
        } else if (b.getManualDriverName() != null && !b.getManualDriverName().isBlank()) {
            builder.driverName(b.getManualDriverName())
                   .driverPhone(b.getManualDriverPhone());
        }

        builder.manualVehicleNumber(b.getManualVehicleNumber())
               .manualVehicleModel(b.getManualVehicleModel())
               .vehicleDisplayName(b.getVehicleDisplayName())
               .manualDriverName(b.getManualDriverName())
               .manualDriverPhone(b.getManualDriverPhone())
               .manualVendorName(b.getManualVendorName());

        // Only reveal ride OTP if booking is confirmed or on the way
        if (b.getStatus() == BookingStatus.CONFIRMED || b.getStatus() == BookingStatus.ON_THE_WAY || b.getStatus() == BookingStatus.IN_TRANSIT) {
            builder.rideOtp(b.getRideOtp());
        }
        builder.billingOtp(b.getBillingOtp());

        builder.addons(extractAddons(b));
        return builder.build();
    }

    public static java.util.List<BookingAddonItem> extractAddons(Booking b) {
        java.util.List<BookingAddonItem> list = new java.util.ArrayList<>();
        if (b == null) return list;

        String spec = b.getSpecialInstructions() != null ? b.getSpecialInstructions() : "";
        String specLower = spec.toLowerCase();

        // 1. Language Chauffeur
        if (specLower.contains("language chauffeur") || specLower.contains("language driver")) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("Language Chauffeur\\s*(?:\\(([^)]+)\\))?\\s*(?:\\([?₹]?(\\d+)\\))?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            String lang = "English";
            BigDecimal fee = new BigDecimal("199.00");
            if (m.find()) {
                if (m.group(1) != null && !m.group(1).isBlank() && !m.group(1).matches("\\d+")) lang = m.group(1).trim();
                if (m.group(2) != null) fee = new BigDecimal(m.group(2));
                else if (m.group(1) != null && m.group(1).matches("\\d+")) fee = new BigDecimal(m.group(1));
            }
            list.add(BookingAddonItem.builder()
                    .id("language_chauffeur")
                    .name("Language Chauffeur (" + lang + ")")
                    .description("Verified chauffeur fluent in " + lang)
                    .sacCode("9966")
                    .packageQty("1 Chauffeur")
                    .price(fee)
                    .emoji("🗣️")
                    .build());
        }

        // 2. Luggage Carrier / Rooftop Carrier
        if (specLower.contains("luggage") || specLower.contains("roof")) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?:Luggage\\s*/\\s*Rooftop Carrier|Luggage Carrier Added|Luggage Carrier|Roof\\s*top Carrier)[^?₹)]*\\(?[?₹]?(\\d+)\\)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            BigDecimal fee = new BigDecimal("249.00");
            if (m.find() && m.group(1) != null) {
                fee = new BigDecimal(m.group(1));
            }
            list.add(BookingAddonItem.builder()
                    .id("luggage_carrier")
                    .name("Luggage / Rooftop Carrier")
                    .description("Mounted carrier for extra luggage capacity")
                    .sacCode("9966")
                    .packageQty("1 Unit")
                    .price(fee)
                    .emoji("🧳")
                    .build());
        }

        // 3. Vehicle < 3 Years Old
        if (specLower.contains("< 3 years") || specLower.contains("less than 3 years")) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?:Guaranteed Car < 3 Years|Car < 3 Years|Less than 3 years)[^?₹)]*\\(?[?₹]?(\\d+)\\)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            BigDecimal fee = new BigDecimal("299.00");
            if (m.find() && m.group(1) != null) {
                fee = new BigDecimal(m.group(1));
            }
            list.add(BookingAddonItem.builder()
                    .id("less_than_3_years")
                    .name("Guaranteed Car < 3 Years Old")
                    .description("Pristine, latest model commercial vehicle")
                    .sacCode("9966")
                    .packageQty("1 Vehicle")
                    .price(fee)
                    .emoji("✨")
                    .build());
        }

        // 3b. Diesel Vehicle
        if (specLower.contains("diesel vehicle")) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("Diesel Vehicle[^?₹)]*\\(?[?₹]?(\\d+)\\)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            BigDecimal fee = new BigDecimal("249.00");
            if (m.find() && m.group(1) != null) {
                fee = new BigDecimal(m.group(1));
            }
            list.add(BookingAddonItem.builder()
                    .id("diesel_vehicle")
                    .name("Diesel Vehicle")
                    .description("Guaranteed diesel vehicle upgrade")
                    .sacCode("9966")
                    .packageQty("1 Vehicle")
                    .price(fee)
                    .emoji("⛽")
                    .build());
        }

        // 4. FASTag Tolls
        if (specLower.contains("fastag") || specLower.contains("toll") || (b.getTollCharges() != null && b.getTollCharges().compareTo(BigDecimal.ZERO) > 0)) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?:FASTag\\s*Tolls|FASTag\\s*Toll|Expressway FASTag Pass|Expressway FASTag|Highway FASTag)[^?₹)]*\\(?[?₹]?(\\d+)\\)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            BigDecimal fee = b.getTollCharges() != null && b.getTollCharges().compareTo(BigDecimal.ZERO) > 0 ? b.getTollCharges() : new BigDecimal("350.00");
            if (m.find() && m.group(1) != null) {
                fee = new BigDecimal(m.group(1));
            }
            list.add(BookingAddonItem.builder()
                    .id("expressway")
                    .name("FASTag Highway Tolls")
                    .description("Prepaid electronic highway toll plaza pass")
                    .sacCode("9966")
                    .packageQty("1 Trip")
                    .price(fee)
                    .emoji("🛣️")
                    .build());
        }

        // 5. State Permit / Entry Tax
        if (specLower.contains("permit") || specLower.contains("entry tax") || (b.getPermitCharges() != null && b.getPermitCharges().compareTo(BigDecimal.ZERO) > 0)) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?:State Permit\\s*/\\s*Entry Tax|State Permit|Border Entry Tax)[^?₹)]*\\(?[?₹]?(\\d+)\\)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            BigDecimal fee = b.getPermitCharges() != null && b.getPermitCharges().compareTo(BigDecimal.ZERO) > 0 ? b.getPermitCharges() : new BigDecimal("500.00");
            if (m.find() && m.group(1) != null) {
                fee = new BigDecimal(m.group(1));
            }
            list.add(BookingAddonItem.builder()
                    .id("state_permit")
                    .name("State Permit / Entry Tax")
                    .description("Inter-state border commercial entry tax & permit")
                    .sacCode("9966")
                    .packageQty("1 Permit")
                    .price(fee)
                    .emoji("📋")
                    .build());
        }

        // 6. Parking Charges
        if (specLower.contains("parking") || (b.getParkingCharges() != null && b.getParkingCharges().compareTo(BigDecimal.ZERO) > 0)) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("Parking Charges[^?₹)]*\\(?[?₹]?(\\d+)\\)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            BigDecimal fee = b.getParkingCharges() != null && b.getParkingCharges().compareTo(BigDecimal.ZERO) > 0 ? b.getParkingCharges() : new BigDecimal("100.00");
            if (m.find() && m.group(1) != null) {
                fee = new BigDecimal(m.group(1));
            }
            list.add(BookingAddonItem.builder()
                    .id("parking_charges")
                    .name("Parking Charges Allowance")
                    .description("Airport, railway & local parking fees")
                    .sacCode("9966")
                    .packageQty("Actuals")
                    .price(fee)
                    .emoji("🅿️")
                    .build());
        }

        // 7. Driver Allowance (Bata) - excluded for Airport transfers
        boolean isAirportTrip = b.getTripType() != null && b.getTripType().toUpperCase().contains("AIRPORT");
        if (!isAirportTrip && (specLower.contains("allowance") || specLower.contains("bata") || (b.getDriverAllowanceCharges() != null && b.getDriverAllowanceCharges().compareTo(BigDecimal.ZERO) > 0))) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?:Driver\\s*Allowance|Driver\\s*Bata)[^?₹)]*\\(?[?₹]?(\\d+)\\)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            BigDecimal fee = b.getDriverAllowanceCharges() != null && b.getDriverAllowanceCharges().compareTo(BigDecimal.ZERO) > 0 ? b.getDriverAllowanceCharges() : new BigDecimal("400.00");
            if (m.find() && m.group(1) != null) {
                fee = new BigDecimal(m.group(1));
            }
            list.add(BookingAddonItem.builder()
                    .id("driver_allowance")
                    .name("Driver Allowance (Bata)")
                    .description("Additional driver day/night allowance")
                    .sacCode("9966")
                    .packageQty("1 Duty")
                    .price(fee)
                    .emoji("👨‍✈️")
                    .build());
        }

        // 8. Pet Friendly Accommodation
        boolean isPet = Boolean.TRUE.equals(b.getIsPetFriendly()) || specLower.contains("pet friendly") || specLower.contains("pet fee") || (b.getPetCharge() != null && b.getPetCharge().compareTo(BigDecimal.ZERO) > 0);
        if (isPet) {
            String pType = b.getPetType() != null && !b.getPetType().isBlank() ? b.getPetType() : "Pet";
            int pCount = b.getPetCount() != null && b.getPetCount() > 0 ? b.getPetCount() : 1;
            BigDecimal pCharge = b.getPetCharge() != null && b.getPetCharge().compareTo(BigDecimal.ZERO) > 0 ? b.getPetCharge() : BigDecimal.ZERO;
            if (pCharge.compareTo(BigDecimal.ZERO) == 0) {
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("Pet Friendly Cab[^?₹)]*Fee:\\s*[?₹]?(\\d+)", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
                if (m.find() && m.group(1) != null) {
                    pCharge = new BigDecimal(m.group(1));
                } else {
                    pCharge = new BigDecimal("500.00");
                }
            }
            list.add(BookingAddonItem.builder()
                    .id("pet_friendly")
                    .name("Pet Friendly Cab (" + pType + " × " + pCount + ")")
                    .description("Cabin seat protector & pet sanitization package")
                    .sacCode("9966")
                    .packageQty("1 Surcharge")
                    .price(pCharge)
                    .emoji("🐾")
                    .build());
        }

        // 9. Other Extras
        if (specLower.contains("other extras") || (b.getOtherCharges() != null && b.getOtherCharges().compareTo(BigDecimal.ZERO) > 0)) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("Other Extras(?::\\s*([^()]+))?\\s*\\(?[?₹]?(\\d+)\\)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(spec);
            String note = "";
            BigDecimal fee = b.getOtherCharges() != null && b.getOtherCharges().compareTo(BigDecimal.ZERO) > 0 ? b.getOtherCharges() : new BigDecimal("250.00");
            if (m.find()) {
                if (m.group(1) != null) note = m.group(1).trim();
                if (m.group(2) != null) fee = new BigDecimal(m.group(2));
            }
            list.add(BookingAddonItem.builder()
                    .id("other_extras")
                    .name(note.isEmpty() ? "Other Extras" : "Other Extras (" + note + ")")
                    .description(note.isEmpty() ? "Custom extra charges or special accommodations" : note)
                    .sacCode("9966")
                    .packageQty("1 Unit")
                    .price(fee)
                    .emoji("➕")
                    .build());
        }

        return list;
    }

    /**
     * Masks the customer total fare so the assigned vendor strictly sees only their contracted vendor payout amount.
     */
    public static BookingResponse fromEntityForVendor(Booking b) {
        if (b == null) return null;
        BookingResponse resp = fromEntity(b);
        BigDecimal payout = b.getVendorPayout() != null ? b.getVendorPayout() : b.getTotalFare();
        resp.setTotalFare(b.getFinalTotalFare() != null ? b.getFinalTotalFare() : (b.getTotalFare() != null ? b.getTotalFare() : payout));
        resp.setVendorPayout(payout);
        resp.setDueAmount(b.getDueAmount() != null ? b.getDueAmount() : payout);
        resp.setBillingOtp(null);
        return resp;
    }
}
