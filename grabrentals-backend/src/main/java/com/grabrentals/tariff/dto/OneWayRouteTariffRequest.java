package com.grabrentals.tariff.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OneWayRouteTariffRequest {

    private UUID id;

    @NotBlank(message = "Origin city is required")
    private String fromCity;

    private String fromState;

    @NotBlank(message = "Destination city is required")
    private String toCity;

    private String toState;

    private Boolean bidirectional;

    private String pricingType; // REGULAR or SEASONAL

    @NotBlank(message = "Vehicle category is required")
    private String category;

    private String modelName;

    @NotBlank(message = "Fuel type is required")
    private String fuelType;

    @NotBlank(message = "Seating capacity is required")
    private String seatingCapacity;

    @NotNull(message = "Customer fare is required")
    @Positive(message = "Customer fare must be positive")
    private BigDecimal customerFare;

    private BigDecimal vendorFare;

    private BigDecimal vendorPercentage;

    @NotNull(message = "Included KM is required")
    @Positive(message = "Included KM must be positive")
    private Integer includedKm;

    @NotNull(message = "Extra KM rate is required")
    @Positive(message = "Extra KM rate must be positive")
    private BigDecimal extraKmRate;

    private BigDecimal vendorExtraKmRate;

    private BigDecimal discountPercentage;

    private String seasonName;

    private LocalDate startDate;

    private LocalDate endDate;

    private String status;
}
