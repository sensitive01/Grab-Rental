package com.grabrentals.tariff.service;

import com.grabrentals.tariff.entity.OneWayRouteTariff;
import com.grabrentals.tariff.repository.OneWayRouteTariffRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class OneWayRouteTariffServiceTest {

    private OneWayRouteTariffService service;

    @BeforeEach
    void setUp() {
        OneWayRouteTariff blrToChe = OneWayRouteTariff.builder()
                .fromCity("Bangalore")
                .toCity("Chennai")
                .bidirectional(true)
                .pricingType("REGULAR")
                .category("Sedan")
                .modelName("Dzire")
                .fuelType("CNG")
                .customerFare(new BigDecimal("4999.00"))
                .vendorFare(new BigDecimal("3800.00"))
                .includedKm(350)
                .extraKmRate(new BigDecimal("14.00"))
                .status("ACTIVE")
                .build();

        OneWayRouteTariffRepository stubRepo = (OneWayRouteTariffRepository) Proxy.newProxyInstance(
                OneWayRouteTariffRepository.class.getClassLoader(),
                new Class[]{OneWayRouteTariffRepository.class},
                (proxy, method, args) -> {
                    OneWayRouteTariff etiosDiesel = OneWayRouteTariff.builder()
                            .fromCity("Bangalore")
                            .toCity("Chennai")
                            .bidirectional(true)
                            .pricingType("REGULAR")
                            .category("Sedan")
                            .modelName("Etios")
                            .fuelType("Diesel")
                            .customerFare(new BigDecimal("5199.00"))
                            .vendorFare(new BigDecimal("3950.00"))
                            .includedKm(350)
                            .extraKmRate(new BigDecimal("14.00"))
                            .status("ACTIVE")
                            .build();
                    OneWayRouteTariff suvCategoryWide = OneWayRouteTariff.builder()
                            .fromCity("Bangalore")
                            .toCity("Chennai")
                            .bidirectional(true)
                            .pricingType("REGULAR")
                            .category("SUV")
                            .modelName("ALL")
                            .fuelType("Diesel")
                            .customerFare(new BigDecimal("6500.00"))
                            .vendorFare(new BigDecimal("4875.00"))
                            .vendorPercentage(new BigDecimal("75.00"))
                            .includedKm(350)
                            .extraKmRate(new BigDecimal("18.00"))
                            .status("ACTIVE")
                            .build();
                    if ("findByStatusOrderByFromCityAscToCityAsc".equals(method.getName())) {
                        return List.of(blrToChe, etiosDiesel, suvCategoryWide);
                    }
                    return List.of();
                }
        );

        service = new OneWayRouteTariffService(stubRepo);
    }

    @Test
    void matchesCityAliasBengaluruToChennai() {
        Optional<OneWayRouteTariff> match = service.findMatchingRouteTariff(
                "Bengaluru", "Chennai", "Sedan", "Dzire", "CNG", LocalDate.of(2026, 12, 19)
        );
        assertTrue(match.isPresent());
        assertEquals(new BigDecimal("4999.00"), match.get().getCustomerFare());
    }

    @Test
    void matchesReverseDirectionWhenBidirectional() {
        Optional<OneWayRouteTariff> match = service.findMatchingRouteTariff(
                "Chennai", "Bengaluru", "Sedan", "Dzire", "CNG", LocalDate.of(2026, 12, 19)
        );
        assertTrue(match.isPresent());
        assertEquals(new BigDecimal("3800.00"), match.get().getVendorFare());
    }

    @Test
    void returnsEmptyWhenNoRouteConfigured() {
        Optional<OneWayRouteTariff> match = service.findMatchingRouteTariff(
                "Bangalore", "Madurai", "Sedan", "Dzire", "CNG", LocalDate.of(2026, 12, 19)
        );
        assertTrue(match.isEmpty());
    }

    @Test
    void matchesDistinctPricesForDifferentModelsAndFuels() {
        Optional<OneWayRouteTariff> dzire = service.findMatchingRouteTariff(
                "Bangalore", "Chennai", "Sedan", "Dzire", "CNG", LocalDate.of(2026, 12, 19)
        );
        Optional<OneWayRouteTariff> etios = service.findMatchingRouteTariff(
                "Bangalore", "Chennai", "Sedan", "Etios", "Diesel", LocalDate.of(2026, 12, 19)
        );
        assertTrue(dzire.isPresent());
        assertTrue(etios.isPresent());
        assertEquals(new BigDecimal("4999.00"), dzire.get().getCustomerFare());
        assertEquals(new BigDecimal("5199.00"), etios.get().getCustomerFare());
    }

    @Test
    void matchesCategoryWiseRouteAcrossModels() {
        Optional<OneWayRouteTariff> ertiga = service.findMatchingRouteTariff(
                "Bangalore", "Chennai", "SUV", "Ertiga", "Diesel", LocalDate.of(2026, 12, 19)
        );
        Optional<OneWayRouteTariff> rumion = service.findMatchingRouteTariff(
                "Bangalore", "Chennai", "SUV", "Rumion", "Diesel", LocalDate.of(2026, 12, 19)
        );
        assertTrue(ertiga.isPresent());
        assertTrue(rumion.isPresent());
        assertEquals(new BigDecimal("6500.00"), ertiga.get().getCustomerFare());
        assertEquals(new BigDecimal("6500.00"), rumion.get().getCustomerFare());
    }
}
