package com.grabrentals.tariff.dto;

import com.grabrentals.tariff.entity.OneWayRouteTariff;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OneWayRouteTariffResponse {
    private UUID id;
    private String fromCity;
    private String fromState;
    private String toCity;
    private String toState;
    private Boolean bidirectional;
    private String pricingType;
    private String category;
    private String modelName;
    private String fuelType;
    private String seatingCapacity;
    private BigDecimal customerFare;
    private BigDecimal vendorFare;
    private BigDecimal vendorPercentage;
    private Integer includedKm;
    private BigDecimal extraKmRate;
    private BigDecimal vendorExtraKmRate;
    private BigDecimal discountPercentage;
    private String seasonName;
    private LocalDate startDate;
    private LocalDate endDate;
    private String status;
    private Instant createdAt;
    private Instant updatedAt;

    public static OneWayRouteTariffResponse fromEntity(OneWayRouteTariff entity) {
        return OneWayRouteTariffResponse.builder()
                .id(entity.getId())
                .fromCity(entity.getFromCity())
                .fromState(entity.getFromState())
                .toCity(entity.getToCity())
                .toState(entity.getToState())
                .bidirectional(Boolean.TRUE.equals(entity.getBidirectional()))
                .pricingType(entity.getPricingType())
                .category(entity.getCategory())
                .modelName(entity.getModelName())
                .fuelType(entity.getFuelType())
                .seatingCapacity(entity.getSeatingCapacity())
                .customerFare(entity.getCustomerFare())
                .vendorFare(entity.getVendorFare())
                .vendorPercentage(entity.getVendorPercentage())
                .includedKm(entity.getIncludedKm())
                .extraKmRate(entity.getExtraKmRate())
                .vendorExtraKmRate(entity.getVendorExtraKmRate())
                .discountPercentage(entity.getDiscountPercentage())
                .seasonName(entity.getSeasonName())
                .startDate(entity.getStartDate())
                .endDate(entity.getEndDate())
                .status(entity.getStatus())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
