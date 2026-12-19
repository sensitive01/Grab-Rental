package com.grabrentals.customer.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PublicVehicleCardDto {
    private String id;
    private String title;
    private String subtitle;
    private String category;
    private Double rating;
    private Integer ratingCount;
    private Integer seating;
    private Integer seatingCapacity;
    private String image;
    private Integer includedKms;
    private String postLimitRate;
    private PublicPricingDto pricing;
    private List<String> fuelOptions;
    private List<String> inclusions;
    private List<String> exclusions;
    private Integer availableCount;
    private String badge;
    private String vehicleNumber;
    private String regNumber;
    private String vehicleType;
    private String fuelType;
    private String transmission;
    private Integer year;
    private BigDecimal dailyPrice;
    private BigDecimal perKmRate;
    private BigDecimal extraKmRate;
    private String location;
    private String chauffeur;
    private Double chauffeurRating;
    private String status;
    private String description;

    public Integer getSeatingCapacity() {
        return seatingCapacity != null ? seatingCapacity : seating;
    }

    public Integer getSeating() {
        return seating != null ? seating : seatingCapacity;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PublicPricingDto {
        private BigDecimal originalPrice;
        private BigDecimal discountedPrice;
        private BigDecimal totalFare;
        private BigDecimal baseFare;
        private BigDecimal driverAllowance;
        private BigDecimal chargesAndTaxes;
        private BigDecimal advanceAmount;
        private BigDecimal gstPercentage;
        private BigDecimal driverAllowancePercentage;
        private String driverAllowanceType;
        private String driverAllowanceLabel;
        private BigDecimal discountPercentage;
        private BigDecimal petCharge;
        private BigDecimal vendorPetCharge;
        private Integer baseIncludedKm;
        @com.fasterxml.jackson.annotation.JsonProperty("isFixedRoute")
        private Boolean isFixedRoute;
        private BigDecimal routeVendorFare;
    }
}
