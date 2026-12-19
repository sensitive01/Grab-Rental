package com.grabrentals.customer.service;

import com.grabrentals.common.exception.BadRequestException;
import com.grabrentals.coupon.dto.CouponValidateResponseDto;
import com.grabrentals.coupon.service.CouponService;
import com.grabrentals.customer.dto.BookingCreateRequest;
import com.grabrentals.customer.dto.PublicVehicleCardDto;
import com.grabrentals.customer.dto.VehicleSearchResponseDto;
import com.grabrentals.tariff.entity.PricingTaxConfig;
import com.grabrentals.tariff.service.PricingTaxConfigService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class FareVerificationServiceTest {

    private FareVerificationService fareVerificationService;

    @BeforeEach
    void setUp() {
        PricingTaxConfig defaultTaxConfig = PricingTaxConfig.builder()
                .gstType("PERCENTAGE")
                .gstPercentage(new BigDecimal("5.00"))
                .driverAllowanceType("PERCENTAGE")
                .driverAllowancePercentage(new BigDecimal("10.00"))
                .expresswayFee(new BigDecimal("415.00"))
                .languageChauffeurFee(new BigDecimal("199.00"))
                .luggageCarrierFee(new BigDecimal("249.00"))
                .lessThan3YearsFee(new BigDecimal("299.00"))
                .defaultPetCharge(new BigDecimal("499.00"))
                .build();

        PublicVehicleCardDto card = PublicVehicleCardDto.builder()
                .title("Dzire")
                .category("SEDAN")
                .fuelType("CNG")
                .dailyPrice(new BigDecimal("800"))
                .pricing(PublicVehicleCardDto.PublicPricingDto.builder()
                        .baseFare(new BigDecimal("800"))
                        .originalPrice(new BigDecimal("800"))
                        .build())
                .build();

        VehicleSearchResponseDto airportSearchResponse = VehicleSearchResponseDto.builder()
                .vehicles(List.of(card))
                .build();

        PublicVehicleService stubVehicleService = new PublicVehicleService(null, null, null, null, null, null) {
            @Override
            public VehicleSearchResponseDto searchVehicles(
                    String from, String fromCity, String to, String toCity, String stops, String tripType,
                    String pickupDate, String pickupTime, String returnDate, Integer tripDays,
                    String serviceType, Integer overrideDistanceKm
            ) {
                return airportSearchResponse;
            }
        };

        PricingTaxConfigService stubTaxConfigService = new PricingTaxConfigService(null) {
            @Override
            public PricingTaxConfig getConfig() {
                return defaultTaxConfig;
            }
        };

        CouponService stubCouponService = new CouponService(null, null, null) {
            @Override
            public CouponValidateResponseDto validateCoupon(
                    String code, BigDecimal rideAmount, String customerPhone, String customerEmail,
                    String tripType, String state, String city
            ) {
                if ("RAZORPAY1".equalsIgnoreCase(code)) {
                    return CouponValidateResponseDto.builder()
                            .valid(true)
                            .code("RAZORPAY1")
                            .discountAmount(BigDecimal.ZERO)
                            .build();
                }
                return CouponValidateResponseDto.builder()
                        .valid(false)
                        .code(code)
                        .message("Invalid coupon code.")
                        .build();
            }
        };

        fareVerificationService = new FareVerificationService(
                stubVehicleService, stubTaxConfigService, stubCouponService
        );
    }

    private BookingCreateRequest buildAirportRequest(BigDecimal totalFare, String couponCode) {
        return BookingCreateRequest.builder()
                .tripType("Airport Drop")
                .serviceType("AIRPORT")
                .pickupCity("Bengaluru")
                .dropCity("Kempegowda International Airport (BLR)")
                .pickupAddress("16, 9th Cross Rd, Sarakki Nagar, Bengaluru")
                .pickupDateTime(LocalDateTime.of(2026, 12, 19, 16, 30))
                .vehicleCategory("SEDAN")
                .vehicleModel("Dzire")
                .fuelType("CNG")
                .distanceKm(35.0)
                .totalFare(totalFare)
                .couponCode(couponCode)
                .build();
    }

    @Test
    void verifyOrReject_acceptsValidAirportFare() {
        // 800 + 80 (10% allowance) = 880; 880 + 44 (5% GST) = 924
        BookingCreateRequest req = buildAirportRequest(new BigDecimal("924"), null);
        fareVerificationService.verifyOrReject(req, null);
    }

    @Test
    void verifyOrReject_rejectsTamperedLowFare() {
        BookingCreateRequest req = buildAirportRequest(new BigDecimal("10.00"), null);
        assertThrows(BadRequestException.class, () -> fareVerificationService.verifyOrReject(req, null));
    }

    @Test
    void verifyOrReject_allowsOneRupeeWithRazorpay1Coupon() {
        BookingCreateRequest req = buildAirportRequest(BigDecimal.ONE, "RAZORPAY1");
        fareVerificationService.verifyOrReject(req, null);
        assertEquals(new BigDecimal("923.00"), req.getCouponDiscount());
    }
}
