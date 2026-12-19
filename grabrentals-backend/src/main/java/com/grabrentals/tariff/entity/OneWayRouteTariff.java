package com.grabrentals.tariff.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(
    name = "one_way_route_tariffs",
    indexes = {
        @Index(name = "idx_owrt_route", columnList = "from_city, to_city"),
        @Index(name = "idx_owrt_vehicle", columnList = "category, model_name, fuel_type"),
        @Index(name = "idx_owrt_status", columnList = "status")
    }
)
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@EntityListeners(AuditingEntityListener.class)
public class OneWayRouteTariff {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @Column(name = "from_city", nullable = false, length = 100)
    private String fromCity;

    @Column(name = "from_state", length = 100)
    private String fromState;

    @Column(name = "to_city", nullable = false, length = 100)
    private String toCity;

    @Column(name = "to_state", length = 100)
    private String toState;

    @Column(name = "bidirectional", nullable = false)
    @Builder.Default
    private Boolean bidirectional = Boolean.FALSE;

    @Column(name = "pricing_type", nullable = false, length = 30)
    @Builder.Default
    private String pricingType = "REGULAR"; // REGULAR or SEASONAL

    @Column(name = "category", nullable = false, length = 100)
    private String category;

    @Column(name = "model_name", length = 150)
    @Builder.Default
    private String modelName = "ALL";

    @Column(name = "fuel_type", length = 50)
    @Builder.Default
    private String fuelType = "ALL";

    @Column(name = "seating_capacity", length = 30)
    @Builder.Default
    private String seatingCapacity = "ALL";

    @Column(name = "customer_fare", nullable = false, precision = 10, scale = 2)
    private BigDecimal customerFare;

    @Column(name = "vendor_fare", nullable = false, precision = 10, scale = 2)
    private BigDecimal vendorFare;

    @Column(name = "vendor_percentage", precision = 5, scale = 2)
    private BigDecimal vendorPercentage;

    @Column(name = "included_km", nullable = false)
    @Builder.Default
    private Integer includedKm = 350;

    @Column(name = "extra_km_rate", nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal extraKmRate = new BigDecimal("14.00");

    @Column(name = "vendor_extra_km_rate", precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal vendorExtraKmRate = new BigDecimal("11.00");

    @Column(name = "discount_percentage", precision = 5, scale = 2)
    @Builder.Default
    private BigDecimal discountPercentage = BigDecimal.ZERO;

    @Column(name = "season_name", length = 120)
    private String seasonName;

    @Column(name = "start_date")
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private String status = "ACTIVE";

    @CreatedDate
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at")
    private Instant updatedAt;
}
