package com.grabrentals.customer.service;

import com.grabrentals.user.entity.User;
import com.grabrentals.common.exception.BadRequestException;
import com.grabrentals.coupon.dto.CouponValidateResponseDto;
import com.grabrentals.coupon.service.CouponService;
import com.grabrentals.customer.dto.BookingCreateRequest;
import com.grabrentals.customer.dto.PublicVehicleCardDto;
import com.grabrentals.customer.dto.VehicleSearchResponseDto;
import com.grabrentals.tariff.entity.PricingTaxConfig;
import com.grabrentals.tariff.service.PricingTaxConfigService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class FareVerificationService {

    private static final BigDecimal DEFAULT_TOLERANCE = new BigDecimal("25.00");

    private final PublicVehicleService publicVehicleService;
    private final PricingTaxConfigService pricingTaxConfigService;
    private final CouponService couponService;

    /**
     * Verifies client-submitted fare against authoritative database tariffs, platform tax/allowance
     * settings, add-ons, pet charges, and coupon rules. Throws BadRequestException if tampered.
     */
    public void verifyOrReject(BookingCreateRequest req, User customer) {
        if (req == null) {
            throw new BadRequestException("Booking request is required.");
        }
        if (req.getTotalFare() == null || req.getTotalFare().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException("Total fare must be greater than zero.");
        }

        // Skip verification for Admin/Operations manual bookings
        if (req.getAssignedVehicleId() != null || (req.getInitialStatus() != null && !req.getInitialStatus().isBlank())) {
            return;
        }

        String resolvedServiceType = resolveServiceType(req);
        boolean isLocal = "LOCAL".equals(resolvedServiceType);
        boolean isAirport = "AIRPORT".equals(resolvedServiceType);
        boolean isRoundTrip = !isLocal && !isAirport
                && req.getTripType() != null && req.getTripType().toUpperCase().contains("ROUND");

        String searchTripType = isRoundTrip ? "Round trip" : "One way";
        String pickupDate = req.getPickupDateTime() != null
                ? req.getPickupDateTime().toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE)
                : null;
        String pickupTime = req.getPickupDateTime() != null
                ? req.getPickupDateTime().toLocalTime().format(DateTimeFormatter.ofPattern("HH:mm"))
                : null;
        String returnDate = req.getReturnDateTime() != null
                ? req.getReturnDateTime().toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE)
                : null;

        int tripDays = resolveTripDays(req, isRoundTrip);
        Integer overrideDist = (req.getDistanceKm() != null && req.getDistanceKm() > 0)
                ? (int) Math.round(req.getDistanceKm())
                : null;

        String from = req.getPickupCity() != null && !req.getPickupCity().isBlank()
                ? req.getPickupCity()
                : req.getPickupAddress();
        String to = req.getDropCity() != null && !req.getDropCity().isBlank()
                ? req.getDropCity()
                : req.getDropAddress();

        VehicleSearchResponseDto searchRes = publicVehicleService.searchVehicles(
                from,
                req.getPickupCity(),
                to,
                req.getDropCity(),
                req.getStops(),
                searchTripType,
                pickupDate,
                pickupTime,
                returnDate,
                tripDays,
                resolvedServiceType,
                overrideDist
        );

        List<PublicVehicleCardDto> vehicles = searchRes != null ? searchRes.getVehicles() : null;
        if (vehicles == null || vehicles.isEmpty()) {
            log.warn("[FareVerify] No matching tariff cards returned for serviceType={}, from={}, to={}; skipping strict tariff check.",
                    resolvedServiceType, from, to);
            return;
        }

        PublicVehicleCardDto matched = findMatchingVehicle(vehicles, req.getVehicleModel(), req.getVehicleCategory(), req.getFuelType());
        if (matched == null || matched.getPricing() == null) {
            log.warn("[FareVerify] Could not match vehicle model={}, category={}, fuel={}; skipping strict tariff check.",
                    req.getVehicleModel(), req.getVehicleCategory(), req.getFuelType());
            return;
        }

        PricingTaxConfig taxConfig = pricingTaxConfigService.getConfig();
        PublicVehicleCardDto.PublicPricingDto pricing = matched.getPricing();

        BigDecimal rawBaseFare = pricing.getBaseFare() != null
                ? pricing.getBaseFare()
                : (matched.getDailyPrice() != null ? matched.getDailyPrice() : BigDecimal.ZERO);

        BigDecimal driverAllowance = resolveDriverAllowance(
                isLocal, isAirport, isRoundTrip, tripDays, req.getPickupDateTime(),
                rawBaseFare, pricing, taxConfig
        );

        BigDecimal baseFare = isAirport ? rawBaseFare.add(driverAllowance) : rawBaseFare;
        BigDecimal effectiveDriverAllowance = isAirport ? BigDecimal.ZERO : driverAllowance;

        BigDecimal addonsTotal = computeAddonsTotal(req.getSelectedAddons(), taxConfig);

        BigDecimal taxes = computeTaxes(baseFare, effectiveDriverAllowance, addonsTotal, taxConfig);

        BigDecimal petCharge = BigDecimal.ZERO;
        if (Boolean.TRUE.equals(req.getIsPetFriendly())) {
            petCharge = pricing.getPetCharge() != null
                    ? pricing.getPetCharge()
                    : (taxConfig.getDefaultPetCharge() != null ? taxConfig.getDefaultPetCharge() : BigDecimal.ZERO);
        }

        BigDecimal toll = BigDecimal.ZERO;
        if (!isLocal && !isAirport && !isRoundTrip && req.getTollPrice() != null && req.getTollPrice().compareTo(BigDecimal.ZERO) > 0) {
            long dist = overrideDist != null ? overrideDist : 100L;
            BigDecimal maxToll = BigDecimal.valueOf(Math.max(1000L, dist * 5L));
            toll = req.getTollPrice().min(maxToll);
        }

        BigDecimal grossBeforeCoupon = baseFare
                .add(effectiveDriverAllowance)
                .add(taxes)
                .add(addonsTotal)
                .add(toll)
                .add(petCharge)
                .setScale(0, RoundingMode.HALF_UP);

        BigDecimal expectedTotal = grossBeforeCoupon;
        BigDecimal expectedDiscount = BigDecimal.ZERO;

        if (req.getCouponCode() != null && !req.getCouponCode().isBlank()) {
            String cleanCode = req.getCouponCode().trim().toUpperCase();
            BigDecimal rideAmount = baseFare.add(effectiveDriverAllowance).add(addonsTotal);
            String phone = req.getPassengerPhone() != null && !req.getPassengerPhone().isBlank()
                    ? req.getPassengerPhone()
                    : (customer != null ? customer.getPhone() : null);
            String email = req.getPassengerEmail() != null && !req.getPassengerEmail().isBlank()
                    ? req.getPassengerEmail()
                    : (customer != null ? customer.getEmail() : null);

            CouponValidateResponseDto couponRes = couponService.validateCoupon(
                    cleanCode, rideAmount, phone, email, resolvedServiceType, null, req.getPickupCity()
            );
            if (!couponRes.isValid()) {
                throw new BadRequestException(couponRes.getMessage() != null ? couponRes.getMessage() : "Invalid coupon code.");
            }
            if ("RAZORPAY1".equals(cleanCode)) {
                expectedTotal = BigDecimal.ONE;
                expectedDiscount = grossBeforeCoupon.subtract(BigDecimal.ONE).max(BigDecimal.ZERO);
            } else {
                expectedDiscount = couponRes.getDiscountAmount() != null ? couponRes.getDiscountAmount() : BigDecimal.ZERO;
                expectedTotal = grossBeforeCoupon.subtract(expectedDiscount).max(BigDecimal.ZERO);
            }
            req.setCouponDiscount(expectedDiscount.setScale(2, RoundingMode.HALF_UP));
        } else {
            req.setCouponDiscount(BigDecimal.ZERO);
        }

        BigDecimal tolerance = "RAZORPAY1".equalsIgnoreCase(req.getCouponCode() != null ? req.getCouponCode().trim() : "")
                ? BigDecimal.ZERO
                : DEFAULT_TOLERANCE.max(expectedTotal.multiply(new BigDecimal("0.02")).setScale(2, RoundingMode.HALF_UP));

        if (req.getTotalFare().add(tolerance).compareTo(expectedTotal) < 0) {
            log.warn("[FareVerify] Rejected tampered fare: submitted={}, expected={}, tolerance={}, serviceType={}, model={}",
                    req.getTotalFare(), expectedTotal, tolerance, resolvedServiceType, req.getVehicleModel());
            throw new BadRequestException("Fare verification failed: submitted amount does not match the current tariff.");
        }
    }

    private String resolveServiceType(BookingCreateRequest req) {
        if (req.getServiceType() != null && !req.getServiceType().isBlank()) {
            String st = req.getServiceType().trim().toUpperCase();
            if ("PACKAGE".equals(st)) return "LOCAL";
            return st;
        }
        String tt = req.getTripType() != null ? req.getTripType().toUpperCase() : "";
        if (tt.contains("AIRPORT")) return "AIRPORT";
        if (tt.contains("HOURLY") || tt.contains("LOCAL")) return "LOCAL";
        return "OUTSTATION";
    }

    private int resolveTripDays(BookingCreateRequest req, boolean isRoundTrip) {
        if (!isRoundTrip) return 1;
        if (req.getRentalDays() != null && req.getRentalDays() > 0) return req.getRentalDays();
        if (req.getPickupDateTime() != null && req.getReturnDateTime() != null) {
            long days = ChronoUnit.DAYS.between(req.getPickupDateTime().toLocalDate(), req.getReturnDateTime().toLocalDate());
            return Math.max(1, (int) days + 1);
        }
        return 1;
    }

    private PublicVehicleCardDto findMatchingVehicle(
            List<PublicVehicleCardDto> vehicles,
            String vehicleModel,
            String vehicleCategory,
            String fuelType
    ) {
        String cleanModel = normalizeModel(vehicleModel);
        String cleanCat = vehicleCategory != null ? vehicleCategory.trim().toUpperCase() : "";
        String cleanFuel = fuelType != null ? fuelType.trim().toUpperCase() : "";

        if (!cleanModel.isEmpty() && !cleanFuel.isEmpty()) {
            for (PublicVehicleCardDto v : vehicles) {
                if (normalizeModel(v.getTitle()).equals(cleanModel)
                        && v.getFuelType() != null && v.getFuelType().trim().toUpperCase().equals(cleanFuel)) {
                    return v;
                }
            }
        }
        if (!cleanModel.isEmpty()) {
            for (PublicVehicleCardDto v : vehicles) {
                if (normalizeModel(v.getTitle()).equals(cleanModel)) {
                    return v;
                }
            }
        }
        if (!cleanCat.isEmpty() && !cleanFuel.isEmpty()) {
            for (PublicVehicleCardDto v : vehicles) {
                String vCat = v.getCategory() != null ? v.getCategory().trim().toUpperCase() : "";
                if (vCat.equals(cleanCat) && v.getFuelType() != null && v.getFuelType().trim().toUpperCase().equals(cleanFuel)) {
                    return v;
                }
            }
        }
        if (!cleanCat.isEmpty()) {
            for (PublicVehicleCardDto v : vehicles) {
                String vCat = v.getCategory() != null ? v.getCategory().trim().toUpperCase() : "";
                if (vCat.equals(cleanCat)) {
                    return v;
                }
            }
        }
        return null;
    }

    private String normalizeModel(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("\\s*\\(EV\\)", "").trim().toLowerCase();
    }

    private BigDecimal resolveDriverAllowance(
            boolean isLocal,
            boolean isAirport,
            boolean isRoundTrip,
            int tripDays,
            LocalDateTime pickupDateTime,
            BigDecimal rawBaseFare,
            PublicVehicleCardDto.PublicPricingDto pricing,
            PricingTaxConfig taxConfig
    ) {
        if (isLocal) return BigDecimal.ZERO;

        if (!isAirport && pickupDateTime != null) {
            int hour = pickupDateTime.getHour();
            if (hour >= 22 || hour < 6) {
                return BigDecimal.ZERO;
            }
        }

        if (pricing.getDriverAllowance() != null) {
            if ("FLAT".equalsIgnoreCase(pricing.getDriverAllowanceType())) {
                BigDecimal raw = pricing.getDriverAllowance();
                return raw.multiply(BigDecimal.valueOf(isRoundTrip ? tripDays : 1)).setScale(0, RoundingMode.HALF_UP);
            }
            return pricing.getDriverAllowance().setScale(0, RoundingMode.HALF_UP);
        }

        if ("FLAT".equalsIgnoreCase(taxConfig.getDriverAllowanceType())
                && taxConfig.getDriverAllowanceAmount() != null
                && taxConfig.getDriverAllowanceAmount().compareTo(BigDecimal.ZERO) > 0) {
            return taxConfig.getDriverAllowanceAmount()
                    .multiply(BigDecimal.valueOf(isRoundTrip ? tripDays : 1))
                    .setScale(0, RoundingMode.HALF_UP);
        }

        BigDecimal pct = taxConfig.getDriverAllowancePercentage() != null
                ? taxConfig.getDriverAllowancePercentage()
                : new BigDecimal("10.00");
        return rawBaseFare.multiply(pct).divide(new BigDecimal("100"), 0, RoundingMode.HALF_UP);
    }

    private BigDecimal computeAddonsTotal(List<String> selectedAddons, PricingTaxConfig taxConfig) {
        if (selectedAddons == null || selectedAddons.isEmpty()) return BigDecimal.ZERO;
        BigDecimal total = BigDecimal.ZERO;
        for (String addon : selectedAddons) {
            if (addon == null) continue;
            switch (addon.trim()) {
                case "expressway" -> total = total.add(nonNull(taxConfig.getExpresswayFee(), new BigDecimal("415")));
                case "languageChauffeur" -> total = total.add(nonNull(taxConfig.getLanguageChauffeurFee(), new BigDecimal("199")));
                case "luggageCarrier" -> total = total.add(nonNull(taxConfig.getLuggageCarrierFee(), new BigDecimal("249")));
                case "lessThan3Years" -> total = total.add(nonNull(taxConfig.getLessThan3YearsFee(), new BigDecimal("299")));
                default -> {}
            }
        }
        return total;
    }

    private BigDecimal computeTaxes(BigDecimal baseFare, BigDecimal driverAllowance, BigDecimal addonsTotal, PricingTaxConfig taxConfig) {
        if ("FLAT".equalsIgnoreCase(taxConfig.getGstType())
                && taxConfig.getGstAmount() != null
                && taxConfig.getGstAmount().compareTo(BigDecimal.ZERO) > 0) {
            return taxConfig.getGstAmount().setScale(0, RoundingMode.HALF_UP);
        }
        BigDecimal gstPct = taxConfig.getGstPercentage() != null ? taxConfig.getGstPercentage() : new BigDecimal("5.00");
        return baseFare.add(driverAllowance).add(addonsTotal)
                .multiply(gstPct)
                .divide(new BigDecimal("100"), 0, RoundingMode.HALF_UP);
    }

    private BigDecimal nonNull(BigDecimal val, BigDecimal fallback) {
        return val != null ? val : fallback;
    }
}
