package com.grabrentals.admin.service;

import com.grabrentals.admin.dto.CreateFleetUserRequest;
import com.grabrentals.admin.dto.CreateOperationsUserRequest;
import com.grabrentals.common.exception.EmailAlreadyExistsException;
import com.grabrentals.user.dto.UserResponse;
import com.grabrentals.user.entity.Role;
import com.grabrentals.user.entity.User;
import com.grabrentals.user.entity.UserStatus;
import com.grabrentals.user.repository.UserRepository;
import com.grabrentals.user.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserRepository userRepository;
    private final com.grabrentals.vendor.repository.VendorProfileRepository vendorProfileRepository;
    private final com.grabrentals.vendor.repository.VehicleRepository vehicleRepository;
    private final com.grabrentals.vendor.repository.DriverRepository driverRepository;
    private final com.grabrentals.customer.repository.CustomerProfileRepository customerProfileRepository;
    private final com.grabrentals.customer.repository.CustomerAddressRepository customerAddressRepository;
    private final com.grabrentals.notification.repository.NotificationRepository notificationRepository;
    private final com.grabrentals.customer.repository.BookingRepository bookingRepository;
    private final UserService userService;
    private final PasswordEncoder passwordEncoder;
    private final com.grabrentals.security.CustomUserDetailsService userDetailsService;
    private final com.grabrentals.audit.service.AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public List<UserResponse> getAllUsers() {
        return userService.getAllUsers();
    }

    @Transactional(readOnly = true)
    public UserResponse getUserById(UUID id) {
        return userService.getUserById(id);
    }

    @Transactional(readOnly = true)
    public java.util.Map<String, Object> getVendorFullDetails(UUID id) {
        User user = userService.getUserEntityById(id);
        com.grabrentals.vendor.entity.VendorProfile profile = vendorProfileRepository.findByUserId(id).orElse(null);
        List<com.grabrentals.vendor.entity.Vehicle> vehicles = vehicleRepository.findByUserIdOrderByCreatedAtDesc(id);
        List<com.grabrentals.vendor.entity.Driver> drivers = driverRepository.findByUserIdOrderByCreatedAtDesc(id);

        java.util.Map<String, Object> result = new java.util.LinkedHashMap<>();
        result.put("id", user.getId());
        result.put("name", user.getName());
        result.put("email", user.getEmail());
        result.put("phone", user.getPhone());
        String altPhone = (user.getAlternatePhone() != null && !user.getAlternatePhone().isBlank())
                ? user.getAlternatePhone()
                : null;
        if (altPhone == null && drivers != null) {
            for (com.grabrentals.vendor.entity.Driver d : drivers) {
                if (d.getEmergencyContactPhone() != null && !d.getEmergencyContactPhone().isBlank()) {
                    altPhone = d.getEmergencyContactPhone();
                    break;
                }
            }
        }
        result.put("alternatePhone", altPhone);
        result.put("city", user.getCity());
        result.put("role", user.getRole());
        result.put("status", user.getStatus());
        result.put("businessName", user.getBusinessName());
        result.put("createdAt", user.getCreatedAt());

        if (profile != null) {
            result.put("profileId", profile.getId());
            result.put("companyName", profile.getCompanyName());
            result.put("contactPerson", profile.getContactPerson());
            result.put("tradeName", profile.getTradeName());
            result.put("address", profile.getAddress());
            result.put("gstin", profile.getGstin());
            result.put("pan", profile.getPan());
            result.put("bankName", profile.getBankName());
            result.put("accountNumber", profile.getAccountNumber());
            result.put("ifsc", profile.getIfsc());
            result.put("branch", profile.getBranch());
            result.put("fleetSize", profile.getFleetSize());
            result.put("gstDocumentUrl", profile.getGstDocumentUrl());
            result.put("panDocumentUrl", profile.getPanDocumentUrl());
            result.put("bankProofDocumentUrl", profile.getBankProofDocumentUrl());
            result.put("businessProofDocumentUrl", profile.getBusinessProofDocumentUrl());
            result.put("idProofDocumentUrl", profile.getIdProofDocumentUrl());
            result.put("addressProofDocumentUrl", profile.getAddressProofDocumentUrl());
        }

        result.put("vehicles", vehicles);
        result.put("drivers", drivers);
        return result;
    }

    @Transactional(readOnly = true)
    public List<java.util.Map<String, Object>> getAllVendors() {
        List<User> users = userRepository.findByRoleInOrderByCreatedAtDesc(
                List.of(Role.FLEET, Role.VENDOR)
        );
        if (users.isEmpty()) {
            return java.util.Collections.emptyList();
        }

        // Batch load profiles (1 query)
        java.util.Map<UUID, com.grabrentals.vendor.entity.VendorProfile> profileMap =
                vendorProfileRepository.findAll().stream()
                        .filter(p -> p.getUser() != null)
                        .collect(java.util.stream.Collectors.toMap(
                                p -> p.getUser().getId(),
                                p -> p,
                                (a, b) -> a
                        ));

        // Batch load vehicle counts (1 query)
        java.util.Map<UUID, Long> vehicleCountMap = new java.util.HashMap<>();
        for (Object[] row : vehicleRepository.countVehiclesGroupedByUserId()) {
            if (row != null && row.length >= 2 && row[0] instanceof UUID uId && row[1] instanceof Number num) {
                vehicleCountMap.put(uId, num.longValue());
            }
        }

        // Batch load driver counts (1 query)
        java.util.Map<UUID, Long> driverCountMap = new java.util.HashMap<>();
        for (Object[] row : driverRepository.countDriversGroupedByUserId()) {
            if (row != null && row.length >= 2 && row[0] instanceof UUID uId && row[1] instanceof Number num) {
                driverCountMap.put(uId, num.longValue());
            }
        }

        List<java.util.Map<String, Object>> result = new java.util.ArrayList<>();
        for (User u : users) {
            com.grabrentals.vendor.entity.VendorProfile profile = profileMap.get(u.getId());
            long actualVehicleCount = vehicleCountMap.getOrDefault(u.getId(), 0L);
            long actualDriverCount = driverCountMap.getOrDefault(u.getId(), 0L);

            long fleetCount = actualVehicleCount > 0
                    ? actualVehicleCount
                    : (profile != null && profile.getFleetSize() != null && profile.getFleetSize() > 0 ? profile.getFleetSize() : 0);

            long driverCount = actualDriverCount > 0
                    ? actualDriverCount
                    : (actualVehicleCount > 0 ? actualVehicleCount : (profile != null && profile.getFleetSize() != null && profile.getFleetSize() > 0 ? profile.getFleetSize() : 0));

            java.util.Map<String, Object> map = new java.util.LinkedHashMap<>();
            map.put("id", u.getId());
            map.put("name", (u.getBusinessName() != null && !u.getBusinessName().isBlank())
                    ? u.getBusinessName()
                    : ((profile != null && profile.getCompanyName() != null && !profile.getCompanyName().isBlank())
                            ? profile.getCompanyName()
                            : u.getName()));
            map.put("businessName", u.getBusinessName() != null ? u.getBusinessName() : (profile != null ? profile.getCompanyName() : null));
            map.put("companyName", profile != null ? profile.getCompanyName() : null);
            map.put("contactPerson", profile != null && profile.getContactPerson() != null ? profile.getContactPerson() : u.getName());
            map.put("ownerName", u.getName());
            map.put("email", u.getEmail());
            map.put("phone", u.getPhone());
            map.put("alternatePhone", (u.getAlternatePhone() != null && !u.getAlternatePhone().isBlank()) ? u.getAlternatePhone() : null);
            map.put("city", u.getCity() != null ? u.getCity() : (profile != null && profile.getAddress() != null ? profile.getAddress() : "Primary Hub"));
            map.put("fleetCount", fleetCount);
            map.put("driverCount", driverCount);
            map.put("vehiclesCount", fleetCount);
            map.put("driversCount", driverCount);
            map.put("status", u.getStatus() != null ? u.getStatus().name() : "ACTIVE");
            map.put("role", u.getRole() != null ? u.getRole().name() : "FLEET");
            map.put("createdAt", u.getCreatedAt());
            map.put("gstNumber", profile != null && profile.getGstin() != null ? profile.getGstin() : "Pending Submission");
            map.put("gstStatus", (u.getStatus() == UserStatus.ACTIVE) ? "Verified Active" : "Pending Verification");
            map.put("rating", 5.0);
            result.add(map);
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<UserResponse> getUsersByRole(Role role) {
        return userRepository.findByRole(role).stream()
                .map(UserResponse::fromEntity)
                .collect(java.util.stream.Collectors.toList());
    }

    @Transactional
    public UserResponse updateUserStatus(UUID id, UserStatus newStatus) {
        UserResponse response = userService.updateUserStatus(id, newStatus);
        try {
            auditLogService.logEvent(com.grabrentals.audit.dto.CreateAuditLogRequest.builder()
                    .category("SECURITY")
                    .event("USER_STATUS_CHANGE")
                    .userId(response.getEmail())
                    .userName(response.getName())
                    .userRole(response.getRole() != null ? response.getRole().name() : "USER")
                    .status(newStatus == UserStatus.BLOCKED ? "WARNING" : "SUCCESS")
                    .details("Account status changed to " + newStatus)
                    .build());
        } catch (Exception ignored) {}
        return response;
    }

    @Transactional
    public UserResponse updateUser(UUID id, com.grabrentals.admin.dto.UpdateUserRequest request) {
        User user = userService.getUserEntityById(id);

        if (request.getName() != null && !request.getName().isBlank()) {
            user.setName(request.getName().trim());
        }

        if (request.getPhone() != null && !request.getPhone().isBlank() && !request.getPhone().equals(user.getPhone())) {
            String newPhone = request.getPhone().trim();
            userRepository.findFirstByPhoneOrderByCreatedAtDesc(newPhone).ifPresent(existing -> {
                if (!existing.getId().equals(id)) {
                    throw new IllegalArgumentException("Phone number already in use by another user: " + newPhone);
                }
            });
            user.setPhone(newPhone);
        }

        if (request.getBusinessName() != null) {
            user.setBusinessName(request.getBusinessName().trim());
        }

        if (request.getStatus() != null) {
            user.setStatus(request.getStatus());
        }

        if (request.getRole() != null) {
            user.setRole(request.getRole());
        }

        if (request.getPassword() != null && !request.getPassword().isBlank()) {
            if (request.getPassword().length() < 8) {
                throw new IllegalArgumentException("Password must be at least 8 characters");
            }
            user.setPassword(passwordEncoder.encode(request.getPassword()));
        }

        User saved = userRepository.save(user);

        if (saved.getRole() == Role.FLEET || saved.getRole() == Role.VENDOR) {
            vendorProfileRepository.findByUserId(saved.getId()).ifPresent(fp -> {
                if (saved.getBusinessName() != null) {
                    fp.setCompanyName(saved.getBusinessName());
                }
                fp.setContactPerson(saved.getName());
                vendorProfileRepository.save(fp);
            });
        }

        try {
            auditLogService.logEvent(com.grabrentals.audit.dto.CreateAuditLogRequest.builder()
                    .category("SECURITY")
                    .event("USER_UPDATED")
                    .userId(saved.getEmail())
                    .userName(saved.getName())
                    .userRole(saved.getRole() != null ? saved.getRole().name() : "USER")
                    .status("SUCCESS")
                    .details("Admin updated user profile for " + saved.getEmail())
                    .build());
        } catch (Exception ignored) {}

        return UserResponse.fromEntity(saved);
    }

    @Transactional
    public void deleteUser(UUID id) {
        User user = userService.getUserEntityById(id);

        if (user.getRole() == Role.ADMIN) {
            throw new IllegalArgumentException("System administrator accounts cannot be deleted");
        }

        java.util.Set<UUID> visitedIds = new java.util.HashSet<>();
        purgeUserRecords(user, visitedIds);
    }

    private void purgeUserRecords(User user, java.util.Set<UUID> visitedIds) {
        if (user == null || user.getId() == null || !visitedIds.add(user.getId())) {
            return;
        }
        UUID id = user.getId();

        // 1. Delete associated customer bookings and vendor bookings if any
        List<com.grabrentals.customer.entity.Booking> customerBookings = bookingRepository.findByCustomerIdOrderByCreatedAtDesc(id);
        if (customerBookings != null && !customerBookings.isEmpty()) {
            bookingRepository.deleteAll(customerBookings);
        }
        List<com.grabrentals.customer.entity.Booking> vendorBookings = bookingRepository.findByVendorIdOrderByCreatedAtDesc(id);
        if (vendorBookings != null && !vendorBookings.isEmpty()) {
            bookingRepository.deleteAll(vendorBookings);
        }

        // 2. Unassign and delete associated drivers if any, tracking phones to clean orphaned DRIVER User accounts
        java.util.Set<String> deletedDriverPhones = new java.util.LinkedHashSet<>();
        List<com.grabrentals.vendor.entity.Driver> drivers = driverRepository.findByUserIdOrderByCreatedAtDesc(id);
        if (drivers != null && !drivers.isEmpty()) {
            for (com.grabrentals.vendor.entity.Driver d : drivers) {
                if (d.getPhone() != null && !d.getPhone().isBlank()) {
                    deletedDriverPhones.add(d.getPhone().trim());
                }
                try {
                    bookingRepository.unassignDriver(d.getId());
                } catch (Exception ignored) {}
            }
            driverRepository.deleteAll(drivers);
            driverRepository.flush();
        }

        // 3. Unassign and delete associated vehicles if any
        List<com.grabrentals.vendor.entity.Vehicle> vehicles = vehicleRepository.findByUserIdOrderByCreatedAtDesc(id);
        if (vehicles != null && !vehicles.isEmpty()) {
            for (com.grabrentals.vendor.entity.Vehicle v : vehicles) {
                try {
                    bookingRepository.unassignVehicle(v.getId());
                } catch (Exception ignored) {}
            }
            vehicleRepository.deleteAll(vehicles);
        }

        // 4. Delete fleet/vendor profile if any
        vendorProfileRepository.findByUserId(id).ifPresent(vendorProfileRepository::delete);

        // 5. Delete customer profile if any (fixes foreign key constraint fk69orkdj1un5rh845ngvvmd1xs)
        customerProfileRepository.findByUserId(id).ifPresent(customerProfileRepository::delete);

        // 6. Delete customer addresses if any (fixes foreign key constraint fkhckr7cewpe4l4jfvnt1mdadn2)
        try {
            List<com.grabrentals.customer.entity.CustomerAddress> addresses = customerAddressRepository.findByUserOrderByIsDefaultDescCreatedAtDesc(user);
            if (addresses != null && !addresses.isEmpty()) {
                customerAddressRepository.deleteAll(addresses);
            }
        } catch (Exception ex) {
            log.warn("Could not delete customer addresses for user {}: {}", id, ex.getMessage());
        }

        // 7. Delete notifications for this user if any
        try {
            notificationRepository.deleteByRecipientUserId(id);
        } catch (Exception ex) {
            log.warn("Could not delete user notifications for {}: {}", id, ex.getMessage());
        }

        // 8. Delete user entity
        userRepository.delete(user);

        // 9. Evict security cache
        try {
            userDetailsService.evictUser(user.getEmail());
            userDetailsService.evictUser(user.getPhone());
        } catch (Exception ignored) {}

        // 10. Clean up orphaned DRIVER User accounts for deleted roster drivers not tied to another vendor
        for (String driverPhone : deletedDriverPhones) {
            if (driverRepository.existsByNormalizedPhone(driverPhone)) {
                continue;
            }
            findUserByPhoneCandidates(driverPhone).ifPresent(driverUser -> {
                if (driverUser.getRole() == Role.DRIVER && !visitedIds.contains(driverUser.getId())) {
                    purgeUserRecords(driverUser, visitedIds);
                }
            });
        }

        // 11. Record audit log
        try {
            auditLogService.logEvent(com.grabrentals.audit.dto.CreateAuditLogRequest.builder()
                    .category("SECURITY")
                    .event("USER_DELETED")
                    .userId(user.getEmail())
                    .userName(user.getName())
                    .userRole(user.getRole() != null ? user.getRole().name() : "USER")
                    .status("WARNING")
                    .details("Admin permanently deleted user account: " + user.getEmail())
                    .build());
        } catch (Exception ignored) {}
    }

    private java.util.Optional<User> findUserByPhoneCandidates(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) return java.util.Optional.empty();
        String trimmed = rawPhone.trim();
        java.util.Optional<User> found = userRepository.findFirstByPhoneOrderByCreatedAtDesc(trimmed);
        if (found.isPresent()) return found;

        String digitsOnly = trimmed.replaceAll("[^0-9]", "");
        final String last10 = digitsOnly.length() > 10
                ? digitsOnly.substring(digitsOnly.length() - 10)
                : digitsOnly;
        if (last10.isEmpty()) return java.util.Optional.empty();

        return userRepository.findFirstByPhoneOrderByCreatedAtDesc(last10)
                .or(() -> userRepository.findFirstByPhoneOrderByCreatedAtDesc("+91" + last10))
                .or(() -> userRepository.findFirstByPhoneOrderByCreatedAtDesc("91" + last10));
    }

    @Transactional
    public UserResponse createOperationsUser(CreateOperationsUserRequest request) {
        if (userRepository.existsByEmail(request.getEmail().toLowerCase().trim())) {
            throw new EmailAlreadyExistsException("Email already in use: " + request.getEmail());
        }

        if (userRepository.existsByPhone(request.getPhone().trim())) {
            throw new IllegalArgumentException("Phone number already in use: " + request.getPhone());
        }

        User user = User.builder()
                .name(request.getName().trim())
                .email(request.getEmail().toLowerCase().trim())
                .phone(request.getPhone().trim())
                .password(passwordEncoder.encode(request.getPassword()))
                .role(Role.OPERATIONS)
                .status(UserStatus.ACTIVE)
                .build();

        User saved = userRepository.save(user);

        try {
            auditLogService.logEvent(com.grabrentals.audit.dto.CreateAuditLogRequest.builder()
                    .category("SECURITY")
                    .event("USER_PROVISIONED")
                    .userId(saved.getEmail())
                    .userName(saved.getName())
                    .userRole(Role.OPERATIONS.name())
                    .status("SUCCESS")
                    .details("Admin provisioned new operations staff account: " + saved.getEmail())
                    .build());
        } catch (Exception ignored) {}

        return UserResponse.fromEntity(saved);
    }

    @Transactional
    public UserResponse createVendorUser(com.grabrentals.admin.dto.CreateVendorUserRequest request) {
        if (userRepository.existsByEmail(request.getEmail().toLowerCase().trim())) {
            throw new EmailAlreadyExistsException("Email already in use: " + request.getEmail());
        }

        if (userRepository.existsByPhone(request.getPhone().trim())) {
            throw new IllegalArgumentException("Phone number already in use: " + request.getPhone());
        }

        User user = User.builder()
                .name(request.getName().trim())
                .email(request.getEmail().toLowerCase().trim())
                .phone(request.getPhone().trim())
                .password(passwordEncoder.encode(request.getPassword()))
                .businessName(request.getBusinessName().trim())
                .alternatePhone(request.getAlternatePhone() != null && !request.getAlternatePhone().isBlank() ? request.getAlternatePhone().trim() : null)
                .city(request.getCity() != null && !request.getCity().isBlank() ? request.getCity().trim() : null)
                .role(Role.FLEET)
                .status(request.getStatus() != null ? request.getStatus() : UserStatus.ACTIVE)
                .build();

        User saved = userRepository.save(user);

        int num = Math.abs(saved.getId().hashCode() % 900000) + 100000;
        String address = request.getAddress() != null && !request.getAddress().isBlank()
                ? request.getAddress().trim()
                : (request.getCity() != null ? request.getCity().trim() : null);

        com.grabrentals.vendor.entity.VendorProfile vendorProfile = com.grabrentals.vendor.entity.VendorProfile.builder()
                .user(saved)
                .vendorIdCode("GR-VND-" + num)
                .companyName(request.getBusinessName().trim())
                .contactPerson(request.getName().trim())
                .tradeName(request.getTradeName() != null && !request.getTradeName().isBlank() ? request.getTradeName().trim() : request.getBusinessName().trim())
                .address(address)
                .gstin(request.getGstin() != null && !request.getGstin().isBlank() ? request.getGstin().trim().toUpperCase() : null)
                .pan(request.getPan() != null && !request.getPan().isBlank() ? request.getPan().trim().toUpperCase() : null)
                .bankName(request.getBankName() != null && !request.getBankName().isBlank() ? request.getBankName().trim() : null)
                .accountNumber(request.getAccountNumber() != null && !request.getAccountNumber().isBlank() ? request.getAccountNumber().trim() : null)
                .ifsc(request.getIfsc() != null && !request.getIfsc().isBlank() ? request.getIfsc().trim().toUpperCase() : null)
                .branch(request.getBranch() != null && !request.getBranch().isBlank() ? request.getBranch().trim() : null)
                .fleetSize(request.getFleetSize() != null && request.getFleetSize() > 0 ? request.getFleetSize() : 1)
                .idProofDocumentUrl(request.getIdProofDocumentUrl())
                .addressProofDocumentUrl(request.getAddressProofDocumentUrl())
                .businessProofDocumentUrl(request.getBusinessProofDocumentUrl())
                .gstDocumentUrl(request.getGstDocumentUrl())
                .panDocumentUrl(request.getPanDocumentUrl())
                .build();
        vendorProfileRepository.save(vendorProfile);

        if (request.getVehicleNumber() != null && !request.getVehicleNumber().isBlank()) {
            String vNum = com.grabrentals.vendor.util.VehicleNumberValidator.normalizeAndValidate(request.getVehicleNumber());
            if (!vehicleRepository.existsByNormalizedVehicleNumber(vNum)) {
                com.grabrentals.vendor.entity.Vehicle vehicle = com.grabrentals.vendor.entity.Vehicle.builder()
                        .user(saved)
                        .vehicleNumber(vNum)
                        .vehicleType(request.getVehicleCategory() != null && !request.getVehicleCategory().isBlank() ? request.getVehicleCategory().trim() : "Sedan")
                        .model(request.getVehicleModel() != null && !request.getVehicleModel().isBlank() ? request.getVehicleModel().trim() : "Standard")
                        .seatingCapacity(request.getSeatingCapacity() != null && request.getSeatingCapacity() > 0 ? request.getSeatingCapacity() : 4)
                        .fuelType(request.getFuelType() != null && !request.getFuelType().isBlank() ? request.getFuelType().trim() : "Diesel")
                        .status(com.grabrentals.vendor.entity.VehicleStatus.AVAILABLE)
                        .build();
                com.grabrentals.vendor.entity.Vehicle savedVehicle = vehicleRepository.save(vehicle);

                if (request.getDriverLicenseNumber() != null && !request.getDriverLicenseNumber().isBlank()) {
                    String licNum = request.getDriverLicenseNumber().trim().toUpperCase();
                    if (!driverRepository.existsByLicenseNumberIgnoreCase(licNum)) {
                        com.grabrentals.vendor.entity.Driver driver = com.grabrentals.vendor.entity.Driver.builder()
                                .user(saved)
                                .name(saved.getName())
                                .phone(saved.getPhone())
                                .email(saved.getEmail())
                                .licenseNumber(licNum)
                                .licenseExpiry(java.time.LocalDate.now().plusYears(5))
                                .experienceYears(5)
                                .assignedVehicle(savedVehicle)
                                .status(com.grabrentals.vendor.entity.DriverStatus.AVAILABLE)
                                .build();
                        driverRepository.save(driver);
                    }
                }
            }
        }

        try {
            auditLogService.logEvent(com.grabrentals.audit.dto.CreateAuditLogRequest.builder()
                    .category("SECURITY")
                    .event("USER_PROVISIONED")
                    .userId(saved.getEmail())
                    .userName(saved.getName())
                    .userRole("VENDOR")
                    .status("SUCCESS")
                    .details("Admin provisioned new vendor account (" + request.getBusinessName() + "): " + saved.getEmail())
                    .build());
        } catch (Exception ignored) {}

        return UserResponse.fromEntity(saved);
    }

    @Transactional
    public UserResponse createFleetUser(CreateFleetUserRequest request) {
        return createVendorUser(com.grabrentals.admin.dto.CreateVendorUserRequest.builder()
                .name(request.getName())
                .email(request.getEmail())
                .phone(request.getPhone())
                .password(request.getPassword())
                .businessName(request.getBusinessName())
                .status(request.getStatus())
                .build());
    }

    @Transactional
    public UserResponse createCustomerUser(com.grabrentals.auth.dto.CustomerRegisterRequest request) {
        if (userRepository.existsByEmail(request.getEmail().toLowerCase().trim())) {
            throw new EmailAlreadyExistsException("Email already in use: " + request.getEmail());
        }

        if (userRepository.existsByPhone(request.getPhone().trim())) {
            throw new IllegalArgumentException("Phone number already in use: " + request.getPhone());
        }

        User user = User.builder()
                .name(request.getName().trim())
                .email(request.getEmail().toLowerCase().trim())
                .phone(request.getPhone().trim())
                .password(passwordEncoder.encode(request.getPassword()))
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build();

        User saved = userRepository.save(user);

        try {
            auditLogService.logEvent(com.grabrentals.audit.dto.CreateAuditLogRequest.builder()
                    .category("SECURITY")
                    .event("USER_PROVISIONED")
                    .userId(saved.getEmail())
                    .userName(saved.getName())
                    .userRole(Role.CUSTOMER.name())
                    .status("SUCCESS")
                    .details("Admin provisioned customer account: " + saved.getEmail())
                    .build());
        } catch (Exception ignored) {}

        return UserResponse.fromEntity(saved);
    }
}
