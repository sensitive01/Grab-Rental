package com.grabrentals.auth.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.grabrentals.auth.dto.LoginResponse;
import com.grabrentals.auth.dto.SendOtpRequest;
import com.grabrentals.auth.dto.SendOtpResponse;
import com.grabrentals.auth.dto.VerifyOtpRequest;
import com.grabrentals.customer.repository.CustomerProfileRepository;
import com.grabrentals.security.JwtService;
import com.grabrentals.user.entity.Role;
import com.grabrentals.user.entity.User;
import com.grabrentals.user.entity.UserStatus;
import com.grabrentals.user.repository.UserRepository;
import com.grabrentals.vendor.entity.Driver;
import com.grabrentals.vendor.repository.DriverRepository;
import com.grabrentals.vendor.repository.VendorProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class AuthServiceOtpTest {

    private AuthService authService;
    private OtpService otpService;
    private Optional<User> storedUser;
    private List<Driver> matchingDrivers;
    private User savedUserResult;

    @BeforeEach
    void setUp() {
        storedUser = Optional.empty();
        matchingDrivers = List.of();
        savedUserResult = null;

        otpService = new OtpService(new ObjectMapper());
        ReflectionTestUtils.setField(otpService, "smsEnabled", false);
        ReflectionTestUtils.setField(otpService, "whatsappEnabled", false);
        ReflectionTestUtils.setField(otpService, "exposeDevOtp", true);

        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "jwtSecret", "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970");
        ReflectionTestUtils.setField(jwtService, "jwtExpirationMs", 86400000L);

        UserRepository userRepo = (UserRepository) Proxy.newProxyInstance(
                UserRepository.class.getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findFirstByPhoneOrderByCreatedAtDesc", "findByPhone" -> storedUser;
                    case "save" -> {
                        User u = (User) args[0];
                        if (u.getId() == null) u.setId(UUID.randomUUID());
                        savedUserResult = u;
                        storedUser = Optional.of(u);
                        yield u;
                    }
                    default -> null;
                }
        );

        DriverRepository driverRepo = (DriverRepository) Proxy.newProxyInstance(
                DriverRepository.class.getClassLoader(),
                new Class<?>[]{DriverRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "existsByNormalizedPhone" -> !matchingDrivers.isEmpty();
                    case "findAllByNormalizedPhone" -> matchingDrivers;
                    case "findByNormalizedPhone" -> matchingDrivers.stream().findFirst();
                    default -> null;
                }
        );

        CustomerProfileRepository customerRepo = (CustomerProfileRepository) Proxy.newProxyInstance(
                CustomerProfileRepository.class.getClassLoader(),
                new Class<?>[]{CustomerProfileRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "save" -> args[0];
                    default -> null;
                }
        );

        VendorProfileRepository vendorRepo = (VendorProfileRepository) Proxy.newProxyInstance(
                VendorProfileRepository.class.getClassLoader(),
                new Class<?>[]{VendorProfileRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "existsByUserId" -> true;
                    case "save" -> args[0];
                    default -> null;
                }
        );

        authService = new AuthService(
                userRepo,
                customerRepo,
                vendorRepo,
                new BCryptPasswordEncoder(),
                jwtService,
                otpService,
                null,
                null,
                null,
                driverRepo
        );
    }

    @Test
    @DisplayName("Vendor portal LOGIN rejects deleted vendor phone even when leftover drivers exist")
    void testVendorLoginRejectsDeletedUserEvenIfDriversExist() {
        matchingDrivers = List.of(
                Driver.builder().id(UUID.randomUUID()).name("Driver One").phone("9597335840").build(),
                Driver.builder().id(UUID.randomUUID()).name("Driver Two").phone("+919597335840").build()
        );

        SendOtpRequest sendReq = SendOtpRequest.builder()
                .phone("9597335840")
                .purpose("LOGIN")
                .role("FLEET")
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> authService.sendOtp(sendReq));
        assertTrue(ex.getMessage().contains("No partner account found"));

        // Even if an OTP exists for another reason, verifyOtp for FLEET LOGIN still blocks deleted vendor
        SendOtpResponse rawOtp = otpService.generateAndSendOtp("9597335840");
        VerifyOtpRequest verifyReq = VerifyOtpRequest.builder()
                .phone("9597335840")
                .otp(rawOtp.getDevOtp())
                .role("FLEET")
                .purpose("LOGIN")
                .build();

        IllegalArgumentException verifyEx = assertThrows(IllegalArgumentException.class, () -> authService.verifyOtp(verifyReq));
        assertTrue(verifyEx.getMessage().contains("No partner account found"));
    }

    @Test
    @DisplayName("Vendor portal LOGIN rejects a registered DRIVER login account")
    void testVendorLoginRejectsDriverRoleUser() {
        storedUser = Optional.of(User.builder()
                .id(UUID.randomUUID())
                .name("Suresh")
                .phone("+919597335840")
                .email("9597335840@driver.grabrentals.in")
                .password("encoded")
                .role(Role.DRIVER)
                .status(UserStatus.ACTIVE)
                .build());

        SendOtpRequest sendReq = SendOtpRequest.builder()
                .phone("9597335840")
                .purpose("LOGIN")
                .role("FLEET")
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> authService.sendOtp(sendReq));
        assertTrue(ex.getMessage().contains("Chauffeur"));
    }

    @Test
    @DisplayName("Driver portal LOGIN handles multiple matching Driver rows without NonUniqueResultException")
    void testDriverLoginHandlesDuplicateDriverRows() {
        matchingDrivers = List.of(
                Driver.builder().id(UUID.randomUUID()).name("Newest Driver").phone("9597335840").build(),
                Driver.builder().id(UUID.randomUUID()).name("Older Duplicate").phone("+919597335840").build()
        );

        SendOtpResponse otpRes = authService.sendOtp(SendOtpRequest.builder()
                .phone("9597335840")
                .purpose("LOGIN")
                .role("DRIVER")
                .build());

        assertTrue(otpRes.isUserExists());
        assertEquals("DRIVER", otpRes.getExistingRole());

        LoginResponse loginRes = authService.verifyOtp(VerifyOtpRequest.builder()
                .phone("9597335840")
                .otp(otpRes.getDevOtp())
                .purpose("LOGIN")
                .role("DRIVER")
                .build());

        assertNotNull(loginRes);
        assertNotNull(loginRes.getAccessToken());
        assertEquals(Role.DRIVER, loginRes.getUser().getRole());
        assertNotNull(savedUserResult);
        assertEquals("Newest Driver", savedUserResult.getName());
    }
}
