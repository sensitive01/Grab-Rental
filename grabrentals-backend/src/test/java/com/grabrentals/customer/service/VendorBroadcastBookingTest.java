package com.grabrentals.customer.service;

import com.grabrentals.customer.dto.BookingAssignRequest;
import com.grabrentals.customer.dto.BookingResponse;
import com.grabrentals.customer.dto.VendorDeclineRequest;
import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.customer.entity.BookingVendorAcceptance;
import com.grabrentals.customer.repository.BookingRepository;
import com.grabrentals.customer.repository.BookingVendorAcceptanceRepository;
import com.grabrentals.user.entity.Role;
import com.grabrentals.user.entity.User;
import com.grabrentals.user.entity.UserStatus;
import com.grabrentals.user.repository.UserRepository;
import com.grabrentals.vendor.entity.Driver;
import com.grabrentals.vendor.entity.DriverStatus;
import com.grabrentals.vendor.entity.Vehicle;
import com.grabrentals.vendor.entity.VehicleStatus;
import com.grabrentals.vendor.repository.DriverRepository;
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

        // 1. All ACTIVE vendors receive the open booking regardless of city or vehicle category; PENDING vendors do not
        User pendingVendor = User.builder().id(UUID.randomUUID()).name("Pending Vendor").email("pending@test.com").role(Role.VENDOR).status(UserStatus.PENDING).city("Bangalore").build();
        List<BookingResponse> v1Reqs = service.getVendorBookings(vendor1, BookingStatus.ASSIGNED_TO_VENDOR);
        List<BookingResponse> v2Reqs = service.getVendorBookings(vendor2, BookingStatus.ASSIGNED_TO_VENDOR);
        List<BookingResponse> chennaiReqs = service.getVendorBookings(vendorOtherCity, BookingStatus.ASSIGNED_TO_VENDOR);
        List<BookingResponse> suvReqs = service.getVendorBookings(vendorOtherCat, BookingStatus.ASSIGNED_TO_VENDOR);
        List<BookingResponse> pendingReqs = service.getVendorBookings(pendingVendor, BookingStatus.ASSIGNED_TO_VENDOR);

        assertEquals(1, v1Reqs.size());
        assertEquals(new BigDecimal("2800.00"), v1Reqs.get(0).getVendorPayout());
        assertEquals("OPEN", v1Reqs.get(0).getVendorAcceptanceStatus());
        assertEquals(1, v2Reqs.size());
        assertEquals(1, chennaiReqs.size());
        assertEquals(1, suvReqs.size());
        assertEquals(0, pendingReqs.size());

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

    @Test
    @DisplayName("Assigned/Confirmed vendor cancel with reason frees vehicle, stores reason, and re-broadcasts to other vendors")
    void testConfirmedVendorCancelAndRebroadcast() {
        UUID bookingId = UUID.randomUUID();
        UUID v1Id = UUID.randomUUID();
        UUID v2Id = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();

        User vendor1 = User.builder().id(v1Id).name("Vendor One").email("v1@test.com").role(Role.VENDOR).status(UserStatus.ACTIVE).city("Bangalore").build();
        User vendor2 = User.builder().id(v2Id).name("Vendor Two").email("v2@test.com").role(Role.VENDOR).status(UserStatus.ACTIVE).city("Bangalore").build();
        User admin = User.builder().id(adminId).name("Admin").email("admin@test.com").role(Role.ADMIN).status(UserStatus.ACTIVE).build();

        Vehicle v1Sedan = Vehicle.builder().id(UUID.randomUUID()).user(vendor1).model("Dzire").vehicleType("Sedan").vehicleNumber("KA01AB1234").seatingCapacity(4).status(VehicleStatus.AVAILABLE).build();
        Vehicle v2Sedan = Vehicle.builder().id(UUID.randomUUID()).user(vendor2).model("Etios").vehicleType("Sedan").vehicleNumber("KA01CD5678").seatingCapacity(4).status(VehicleStatus.AVAILABLE).build();

        Booking booking = Booking.builder()
                .id(bookingId)
                .bookingReference("GR-2026-CANCEL1")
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
                    case "findByStatusInOrderByCreatedAtDesc" -> {
                        @SuppressWarnings("unchecked")
                        Collection<BookingStatus> statuses = (Collection<BookingStatus>) args[0];
                        yield statuses.contains(booking.getStatus()) ? List.of(booking) : List.of();
                    }
                    case "findById" -> Optional.of(booking);
                    case "findByBookingReference" -> Optional.of(booking);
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
                        yield List.of();
                    }
                    case "findById" -> {
                        UUID vid = (UUID) args[0];
                        if (vid.equals(v1Sedan.getId())) yield Optional.of(v1Sedan);
                        if (vid.equals(v2Sedan.getId())) yield Optional.of(v2Sedan);
                        yield Optional.empty();
                    }
                    case "save" -> args[0];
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
                    case "deleteAll" -> {
                        @SuppressWarnings("unchecked")
                        Collection<BookingVendorAcceptance> toDelete = (Collection<BookingVendorAcceptance>) args[0];
                        for (BookingVendorAcceptance a : toDelete) acceptances.remove(a.getId());
                        yield null;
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

        // 1. Both vendors accept, Admin selects Vendor 1 & assigns vehicle
        service.vendorAcceptBooking(bookingId, null, vendor1);
        service.vendorAcceptBooking(bookingId, null, vendor2);
        BookingAssignRequest assignReq = new BookingAssignRequest();
        assignReq.setVendorId(v1Id);
        assignReq.setVehicleId(v1Sedan.getId());
        service.assignAcceptedVendor("GR-2026-CANCEL1", assignReq, admin);

        // Simulate Vendor 1 also confirming the booking
        booking.setStatus(BookingStatus.CONFIRMED);
        v1Sedan.setStatus(VehicleStatus.BOOKED);

        // 2. Vendor 1 cancels with a reason
        VendorDeclineRequest cancelReq = new VendorDeclineRequest();
        cancelReq.setReason("Vehicle breakdown before pickup");
        BookingResponse afterCancel = service.vendorDeclineBooking(bookingId, cancelReq, vendor1);

        assertEquals(BookingStatus.REASSIGN_REQUIRED, afterCancel.getStatus());
        assertNull(afterCancel.getVendorId());
        assertNull(afterCancel.getVehicleId());
        assertEquals(VehicleStatus.AVAILABLE, v1Sedan.getStatus());
        assertTrue(afterCancel.getVendorDeclineReason().contains("Vehicle breakdown before pickup"));

        // 3. Booking is re-broadcast to Vendor 2 as OPEN, and hidden from Vendor 1 (DECLINED)
        List<BookingResponse> v1Reqs = service.getVendorBookings(vendor1, BookingStatus.ASSIGNED_TO_VENDOR);
        List<BookingResponse> v2Reqs = service.getVendorBookings(vendor2, BookingStatus.ASSIGNED_TO_VENDOR);
        assertEquals(0, v1Reqs.size());
        assertEquals(1, v2Reqs.size());
        assertEquals("OPEN", v2Reqs.get(0).getVendorAcceptanceStatus());
    }

    @Test
    @DisplayName("Single-fleet vendor acceptance + Admin Choose & Assign auto-assigns sole driver and goes directly to CONFIRMED")
    void testSingleFleetAcceptAndAdminAssignGoesDirectlyToConfirmed() {
        UUID bookingId = UUID.randomUUID();
        UUID singleVendorId = UUID.randomUUID();
        UUID multiVendorId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();

        User singleVendor = User.builder().id(singleVendorId).name("Ajay Single").email("ajay@test.com").role(Role.FLEET).status(UserStatus.ACTIVE).city("Bangalore").build();
        User multiVendor = User.builder().id(multiVendorId).name("Kumar Multi").email("kumar@test.com").role(Role.FLEET).status(UserStatus.ACTIVE).city("Bangalore").build();
        User admin = User.builder().id(adminId).name("Admin").email("admin@test.com").role(Role.ADMIN).status(UserStatus.ACTIVE).build();

        Vehicle singleVeh = Vehicle.builder().id(UUID.randomUUID()).user(singleVendor).model("Dzire").vehicleType("Sedan").vehicleNumber("KA01S1111").seatingCapacity(4).status(VehicleStatus.AVAILABLE).build();
        Driver singleDriver = Driver.builder().id(UUID.randomUUID()).user(singleVendor).name("Ajay Driver").phone("+919999999999").status(DriverStatus.AVAILABLE).build();

        Vehicle multiVeh1 = Vehicle.builder().id(UUID.randomUUID()).user(multiVendor).model("Etios").vehicleType("Sedan").vehicleNumber("KA01M1111").seatingCapacity(4).status(VehicleStatus.AVAILABLE).build();
        Vehicle multiVeh2 = Vehicle.builder().id(UUID.randomUUID()).user(multiVendor).model("Ciaz").vehicleType("Sedan").vehicleNumber("KA01M2222").seatingCapacity(4).status(VehicleStatus.AVAILABLE).build();
        Driver multiDriver1 = Driver.builder().id(UUID.randomUUID()).user(multiVendor).name("Driver 1").phone("+918888811111").status(DriverStatus.AVAILABLE).build();

        Booking singleBooking = Booking.builder()
                .id(bookingId)
                .bookingReference("GR-2026-SINGLE1")
                .pickupCity("Bangalore")
                .dropCity("Mysore")
                .vehicleCategory("Sedan")
                .totalFare(new BigDecimal("3500.00"))
                .vendorPayout(new BigDecimal("2800.00"))
                .status(BookingStatus.PENDING_ALLOCATION)
                .createdAt(Instant.now())
                .build();

        Booking multiBooking = Booking.builder()
                .id(UUID.randomUUID())
                .bookingReference("GR-2026-MULTI1")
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
                    case "findById" -> {
                        UUID id = (UUID) args[0];
                        if (id.equals(singleBooking.getId())) yield Optional.of(singleBooking);
                        if (id.equals(multiBooking.getId())) yield Optional.of(multiBooking);
                        yield Optional.empty();
                    }
                    case "findByBookingReference" -> {
                        String ref = (String) args[0];
                        if ("GR-2026-SINGLE1".equals(ref)) yield Optional.of(singleBooking);
                        if ("GR-2026-MULTI1".equals(ref)) yield Optional.of(multiBooking);
                        yield Optional.empty();
                    }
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
                        if (uid.equals(singleVendorId)) yield List.of(singleVeh);
                        if (uid.equals(multiVendorId)) yield List.of(multiVeh1, multiVeh2);
                        yield List.of();
                    }
                    case "findById" -> {
                        UUID vid = (UUID) args[0];
                        if (vid.equals(singleVeh.getId())) yield Optional.of(singleVeh);
                        if (vid.equals(multiVeh1.getId())) yield Optional.of(multiVeh1);
                        yield Optional.empty();
                    }
                    case "save" -> args[0];
                    default -> null;
                }
        );

        DriverRepository driverRepo = (DriverRepository) Proxy.newProxyInstance(
                DriverRepository.class.getClassLoader(),
                new Class<?>[]{DriverRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByUserIdOrderByCreatedAtDesc" -> {
                        UUID uid = (UUID) args[0];
                        if (uid.equals(singleVendorId)) yield List.of(singleDriver);
                        if (uid.equals(multiVendorId)) yield List.of(multiDriver1);
                        yield List.of();
                    }
                    case "findById" -> {
                        UUID did = (UUID) args[0];
                        if (did.equals(singleDriver.getId())) yield Optional.of(singleDriver);
                        if (did.equals(multiDriver1.getId())) yield Optional.of(multiDriver1);
                        yield Optional.empty();
                    }
                    case "save" -> args[0];
                    default -> null;
                }
        );

        UserRepository userRepo = (UserRepository) Proxy.newProxyInstance(
                UserRepository.class.getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findById" -> {
                        UUID uid = (UUID) args[0];
                        if (uid.equals(singleVendorId)) yield Optional.of(singleVendor);
                        if (uid.equals(multiVendorId)) yield Optional.of(multiVendor);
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
                    case "findByBookingIdOrderByAcceptedAtAsc" -> {
                        UUID bid = (UUID) args[0];
                        yield acceptances.values().stream()
                                .filter(a -> a.getBooking().getId().equals(bid))
                                .toList();
                    }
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

        CustomerBookingService service = new CustomerBookingService(
                bookingRepo, vehicleRepo, driverRepo, userRepo, null, null, null, null, null, null, null, null, null, null
        );
        ReflectionTestUtils.setField(service, "bookingVendorAcceptanceRepository", bvaRepo);

        // 1. Single-fleet vendor accepts -> Admin assigns without driverId -> goes directly to CONFIRMED
        service.vendorAcceptBooking(singleBooking.getId(), null, singleVendor);
        BookingAssignRequest singleAssign = new BookingAssignRequest();
        singleAssign.setVendorId(singleVendorId);
        singleAssign.setVehicleId(singleVeh.getId());
        BookingResponse singleResp = service.assignAcceptedVendor("GR-2026-SINGLE1", singleAssign, admin);

        assertEquals(BookingStatus.CONFIRMED, singleResp.getStatus());
        assertEquals(singleDriver.getId(), singleResp.getDriverId());
        assertNotNull(singleResp.getRideOtp());
        assertEquals(VehicleStatus.BOOKED, singleVeh.getStatus());
        assertEquals(DriverStatus.BOOKED, singleDriver.getStatus());

        // 2. Multi-fleet vendor (>1 vehicle) accepts -> Admin assigns without driverId -> stays ASSIGNED_TO_VENDOR
        service.vendorAcceptBooking(multiBooking.getId(), null, multiVendor);
        BookingAssignRequest multiAssign = new BookingAssignRequest();
        multiAssign.setVendorId(multiVendorId);
        multiAssign.setVehicleId(multiVeh1.getId());
        BookingResponse multiResp = service.assignAcceptedVendor("GR-2026-MULTI1", multiAssign, admin);

        assertEquals(BookingStatus.ASSIGNED_TO_VENDOR, multiResp.getStatus());
        assertNull(multiResp.getDriverId());
    }
}
