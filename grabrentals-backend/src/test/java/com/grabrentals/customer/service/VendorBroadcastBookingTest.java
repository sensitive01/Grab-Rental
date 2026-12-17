package com.grabrentals.customer.service;

import com.grabrentals.customer.dto.BookingAssignRequest;
import com.grabrentals.customer.dto.BookingResponse;
import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.customer.entity.BookingVendorAcceptance;
import com.grabrentals.customer.repository.BookingRepository;
import com.grabrentals.customer.repository.BookingVendorAcceptanceRepository;
import com.grabrentals.user.entity.Role;
import com.grabrentals.user.entity.User;
import com.grabrentals.user.entity.UserStatus;
import com.grabrentals.user.repository.UserRepository;
import com.grabrentals.vendor.entity.Vehicle;
import com.grabrentals.vendor.entity.VehicleStatus;
import com.grabrentals.vendor.repository.VehicleRepository;
import com.grabrentals.vendor.repository.VendorProfileRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class VendorBroadcastBookingTest {

    @Test
    @DisplayName("Broadcast matches onboarding service area & category, allows multi-vendor accept, and lets Admin select one")
    void testBroadcastAcceptAndAdminSelection() {
        UUID bookingId = UUID.randomUUID();
        UUID v1Id = UUID.randomUUID();
        UUID v2Id = UUID.randomUUID();
        UUID vOtherCityId = UUID.randomUUID();
        UUID vOtherCatId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();

        User vendor1 = User.builder().id(v1Id).name("Vendor One").email("v1@test.com").role(Role.VENDOR).status(UserStatus.ACTIVE).city("Mysore, Bengaluru").build();
        User vendor2 = User.builder().id(v2Id).name("Vendor Two").email("v2@test.com").role(Role.VENDOR).status(UserStatus.ACTIVE).city("Bangalore").build();
        User vendorOtherCity = User.builder().id(vOtherCityId).name("Chennai Vendor").email("vc@test.com").role(Role.VENDOR).status(UserStatus.ACTIVE).city("Chennai").build();
        User vendorOtherCat = User.builder().id(vOtherCatId).name("SUV Vendor").email("vs@test.com").role(Role.VENDOR).status(UserStatus.ACTIVE).city("Bangalore").build();
        User admin = User.builder().id(adminId).name("Admin").email("admin@test.com").role(Role.ADMIN).status(UserStatus.ACTIVE).build();

        Vehicle v1Sedan = Vehicle.builder().id(UUID.randomUUID()).user(vendor1).model("Dzire").vehicleType("Sedan").vehicleNumber("KA01AB1234").seatingCapacity(4).status(VehicleStatus.AVAILABLE).build();
        Vehicle v2Sedan = Vehicle.builder().id(UUID.randomUUID()).user(vendor2).model("Etios").vehicleType("Sedan").vehicleNumber("KA01CD5678").seatingCapacity(4).status(VehicleStatus.AVAILABLE).build();
        Vehicle vChennaiSedan = Vehicle.builder().id(UUID.randomUUID()).user(vendorOtherCity).model("Dzire").vehicleType("Sedan").vehicleNumber("TN01EF9999").seatingCapacity(4).status(VehicleStatus.AVAILABLE).build();
        Vehicle vBlrSuv = Vehicle.builder().id(UUID.randomUUID()).user(vendorOtherCat).model("Ertiga").vehicleType("SUV").vehicleNumber("KA01GH0001").seatingCapacity(6).status(VehicleStatus.AVAILABLE).build();

        Booking openBooking = Booking.builder()
                .id(bookingId)
                .bookingReference("GR-2026-TEST1")
                .pickupCity("Bangalore")
                .dropCity("Mysore")
                .vehicleCategory("Sedan")
                .totalFare(new BigDecimal("3500.00"))
                .vendorPayout(new BigDecimal("2800.00"))
                .status(BookingStatus.PENDING_ALLOCATION)
                .createdAt(Instant.now())
                .build();

        Map<UUID, BookingVendorAcceptance> acceptances = new LinkedHashMap<>();

        BookingRepository bookingRepo = (BookingRepository) Proxy.newProxyInstance(
                BookingRepository.class.getClassLoader(),
                new Class<?>[]{BookingRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByVendorIdAndStatusOrderByCreatedAtDesc" -> List.of();
                    case "findByStatusInOrderByCreatedAtDesc" -> List.of(openBooking);
                    case "findById" -> Optional.of(openBooking);
                    case "findByBookingReference" -> Optional.of(openBooking);
                    case "save" -> args[0];
                    default -> null;
                }
        );

        VehicleRepository vehicleRepo = (VehicleRepository) Proxy.newProxyInstance(
                VehicleRepository.class.getClassLoader(),
                new Class<?>[]{VehicleRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByUserIdOrderByCreatedAtDesc" -> {
                        UUID uid = (UUID) args[0];
                        if (uid.equals(v1Id)) yield List.of(v1Sedan);
                        if (uid.equals(v2Id)) yield List.of(v2Sedan);
                        if (uid.equals(vOtherCityId)) yield List.of(vChennaiSedan);
                        if (uid.equals(vOtherCatId)) yield List.of(vBlrSuv);
                        yield List.of();
                    }
                    case "findById" -> {
                        UUID vid = (UUID) args[0];
                        if (vid.equals(v1Sedan.getId())) yield Optional.of(v1Sedan);
                        if (vid.equals(v2Sedan.getId())) yield Optional.of(v2Sedan);
                        yield Optional.empty();
                    }
                    default -> null;
                }
        );

        UserRepository userRepo = (UserRepository) Proxy.newProxyInstance(
                UserRepository.class.getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findById" -> {
                        UUID uid = (UUID) args[0];
                        if (uid.equals(v1Id)) yield Optional.of(vendor1);
                        if (uid.equals(v2Id)) yield Optional.of(vendor2);
                        yield Optional.empty();
                    }
                    default -> null;
                }
        );

        BookingVendorAcceptanceRepository bvaRepo = (BookingVendorAcceptanceRepository) Proxy.newProxyInstance(
                BookingVendorAcceptanceRepository.class.getClassLoader(),
                new Class<?>[]{BookingVendorAcceptanceRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByBookingIdAndVendorId" -> {
                        UUID bid = (UUID) args[0];
                        UUID vid = (UUID) args[1];
                        yield acceptances.values().stream()
                                .filter(a -> a.getBooking().getId().equals(bid) && a.getVendor().getId().equals(vid))
                                .findFirst();
                    }
                    case "findByVendorId" -> {
                        UUID vid = (UUID) args[0];
                        yield acceptances.values().stream()
                                .filter(a -> a.getVendor().getId().equals(vid))
                                .toList();
                    }
                    case "findByBookingIdOrderByAcceptedAtAsc" -> new ArrayList<>(acceptances.values());
                    case "save" -> {
                        BookingVendorAcceptance bva = (BookingVendorAcceptance) args[0];
                        if (bva.getId() == null) bva.setId(UUID.randomUUID());
                        acceptances.put(bva.getId(), bva);
                        yield bva;
                    }
                    case "saveAll" -> {
                        @SuppressWarnings("unchecked")
                        List<BookingVendorAcceptance> list = (List<BookingVendorAcceptance>) args[0];
                        for (BookingVendorAcceptance a : list) acceptances.put(a.getId(), a);
                        yield list;
                    }
                    default -> null;
                }
        );

        VendorProfileRepository profileRepo = (VendorProfileRepository) Proxy.newProxyInstance(
                VendorProfileRepository.class.getClassLoader(),
                new Class<?>[]{VendorProfileRepository.class},
                (proxy, method, args) -> Optional.empty()
        );

        CustomerBookingService service = new CustomerBookingService(
                bookingRepo, vehicleRepo, null, userRepo, null, null, null, null, null, null, null, null, null, null
        );
        ReflectionTestUtils.setField(service, "bookingVendorAcceptanceRepository", bvaRepo);
        ReflectionTestUtils.setField(service, "vendorProfileRepository", profileRepo);

        // 1. Both Bangalore Sedan vendors see the booking with vendorPayout; Chennai & SUV vendors do not
        List<BookingResponse> v1Reqs = service.getVendorBookings(vendor1, BookingStatus.ASSIGNED_TO_VENDOR);
        List<BookingResponse> v2Reqs = service.getVendorBookings(vendor2, BookingStatus.ASSIGNED_TO_VENDOR);
        List<BookingResponse> chennaiReqs = service.getVendorBookings(vendorOtherCity, BookingStatus.ASSIGNED_TO_VENDOR);
        List<BookingResponse> suvReqs = service.getVendorBookings(vendorOtherCat, BookingStatus.ASSIGNED_TO_VENDOR);

        assertEquals(1, v1Reqs.size());
        assertEquals(new BigDecimal("2800.00"), v1Reqs.get(0).getVendorPayout());
        assertEquals("OPEN", v1Reqs.get(0).getVendorAcceptanceStatus());
        assertEquals(1, v2Reqs.size());
        assertEquals(0, chennaiReqs.size());
        assertEquals(0, suvReqs.size());

        // 2. Both vendors accept without locking out the other
        BookingResponse acc1 = service.vendorAcceptBooking(bookingId, null, vendor1);
        BookingResponse acc2 = service.vendorAcceptBooking(bookingId, null, vendor2);
        assertEquals("ACCEPTED", acc1.getVendorAcceptanceStatus());
        assertEquals("ACCEPTED", acc2.getVendorAcceptanceStatus());
        assertEquals(BookingStatus.PENDING_ALLOCATION, openBooking.getStatus());

        // Admin sees both accepted vendors
        BookingResponse adminDetails = service.getBookingDetails("GR-2026-TEST1");
        assertEquals(2, adminDetails.getAcceptedVendorCount());
        assertEquals(2, adminDetails.getVendorAcceptances().size());

        // 3. Admin chooses Vendor 1 & assigns their Sedan vehicle
        BookingAssignRequest assignReq = new BookingAssignRequest();
        assignReq.setVendorId(v1Id);
        assignReq.setVehicleId(v1Sedan.getId());
        BookingResponse assigned = service.assignAcceptedVendor("GR-2026-TEST1", assignReq, admin);

        assertEquals(v1Id, assigned.getVendorId());
        assertEquals(v1Sedan.getId(), assigned.getVehicleId());
        assertEquals(1, acceptances.values().stream().filter(a -> "SELECTED".equals(a.getStatus())).count());
        assertEquals(1, acceptances.values().stream().filter(a -> "NOT_SELECTED".equals(a.getStatus())).count());
    }
}
