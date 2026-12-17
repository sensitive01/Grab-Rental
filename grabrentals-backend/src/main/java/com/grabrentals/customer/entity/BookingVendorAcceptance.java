package com.grabrentals.customer.entity;

import com.grabrentals.user.entity.User;
import com.grabrentals.vendor.entity.Driver;
import com.grabrentals.vendor.entity.Vehicle;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
    name = "booking_vendor_acceptances",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_booking_vendor_acceptance", columnNames = {"booking_id", "vendor_id"})
    },
    indexes = {
        @Index(name = "idx_bva_booking_id", columnList = "booking_id"),
        @Index(name = "idx_bva_vendor_id", columnList = "vendor_id"),
        @Index(name = "idx_bva_status", columnList = "status")
    }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BookingVendorAcceptance {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "booking_id", nullable = false)
    private Booking booking;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "vendor_id", nullable = false)
    private User vendor;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "vehicle_id")
    private Vehicle vehicle;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "driver_id")
    private Driver driver;

    @Column(name = "status", nullable = false, length = 30)
    @Builder.Default
    private String status = "ACCEPTED"; // ACCEPTED, DECLINED, SELECTED, NOT_SELECTED

    @Column(name = "notes", length = 500)
    private String notes;

    @CreationTimestamp
    @Column(name = "accepted_at", updatable = false)
    private Instant acceptedAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private Instant updatedAt;
}
