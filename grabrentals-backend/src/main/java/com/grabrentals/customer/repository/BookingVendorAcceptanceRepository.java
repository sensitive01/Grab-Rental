package com.grabrentals.customer.repository;

import com.grabrentals.customer.entity.BookingVendorAcceptance;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface BookingVendorAcceptanceRepository extends JpaRepository<BookingVendorAcceptance, UUID> {

    Optional<BookingVendorAcceptance> findByBookingIdAndVendorId(UUID bookingId, UUID vendorId);

    List<BookingVendorAcceptance> findByBookingIdOrderByAcceptedAtAsc(UUID bookingId);

    List<BookingVendorAcceptance> findByBookingIdAndStatusOrderByAcceptedAtAsc(UUID bookingId, String status);

    List<BookingVendorAcceptance> findByVendorId(UUID vendorId);

    @Query("SELECT bva.booking.id, COUNT(bva) FROM BookingVendorAcceptance bva " +
           "WHERE bva.booking.id IN :bookingIds AND bva.status = 'ACCEPTED' GROUP BY bva.booking.id")
    List<Object[]> countAcceptedByBookingIds(@Param("bookingIds") Collection<UUID> bookingIds);

    long countByBookingIdAndStatus(UUID bookingId, String status);
}
