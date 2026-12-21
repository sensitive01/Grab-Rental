package com.grabrentals.customer.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BookingCreateRequest {

    @NotBlank(message = "Trip type is required")
    private String tripType;

    @NotBlank(message = "Pickup city is required")
    private String pickupCity;

    private String dropCity;

    private String stops;

    @NotBlank(message = "Pickup address is required")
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

    @NotNull(message = "Pickup date and time is required")
    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm[:ss]")
    private LocalDateTime pickupDateTime;

    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm[:ss]")
    private LocalDateTime returnDateTime;

    @NotBlank(message = "Vehicle category is required")
    private String vehicleCategory;

    private Integer passengerCount;

    private String passengerName;

    private String passengerPhone;

    private String passengerEmail;

    @NotNull(message = "Total fare is required")
    @Positive(message = "Total fare must be greater than zero")
    private BigDecimal totalFare;

    private BigDecimal vendorPayout;

    private BigDecimal advancePaid;

    private String paymentStatus;

    private String specialInstructions;

    private String couponCode;

    private BigDecimal couponDiscount;

    private String paymentMethod;

    private String paymentProofUrl;

    private String paymentUtrNumber;

    private Boolean isPetFriendly;
    private String petType;
    private Integer petCount;
    private BigDecimal petCharge;
    private BigDecimal vendorPetPayout;

    // Dynamic tariff calculation parameters:
    private BigDecimal ratePerKm;
    private BigDecimal driverBata;
    private Integer rentalDays;
    private Double distanceKm;
    private String serviceType;
    private String vehicleModel;
    private String vehicleDisplayName;
    private String fuelType;
    private java.util.List<String> selectedAddons;
    private BigDecimal tollPrice;

    // Optional direct assignment by admin/operations:
    private java.util.UUID assignedVehicleId;
    private java.util.UUID assignedDriverId;
    private String initialStatus;
}
