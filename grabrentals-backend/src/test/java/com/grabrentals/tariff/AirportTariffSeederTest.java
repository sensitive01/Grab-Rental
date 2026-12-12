package com.grabrentals.tariff;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.grabrentals.tariff.config.AirportTariffSeeder;
import com.grabrentals.tariff.entity.AirportTariff;
import com.grabrentals.tariff.service.AirportTariffService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class AirportTariffSeederTest {

    private static List<AirportTariff> seededAirportTariffs;
    private static AirportTariffService service;

    @BeforeAll
    static void setUp() {
        AirportTariffSeeder seeder = new AirportTariffSeeder(null, new ObjectMapper());
        List<AirportTariffSeeder.AirportRateRecord> records = seeder.loadMatrixFromClasspath();
        assertEquals(80, records.size(), "Expected 80 Sedan & SUV airport rate records");
        seededAirportTariffs = seeder.buildEntitiesForAllHubs(records);
        service = new AirportTariffService(null);
    }

    @Test
    @DisplayName("Verify 80 rules seeded across all 15 airport cities only")
    void testHubCountAndServiceability() {
        assertEquals(15 * 80, seededAirportTariffs.size());
        assertTrue(seededAirportTariffs.stream().anyMatch(t -> "Bangalore".equals(t.getCity())));
        assertTrue(seededAirportTariffs.stream().anyMatch(t -> "Chennai".equals(t.getCity())));
        assertTrue(seededAirportTariffs.stream().anyMatch(t -> "Mumbai".equals(t.getCity())));
        assertFalse(seededAirportTariffs.stream().anyMatch(t -> "Theni".equalsIgnoreCase(t.getCity())));
        assertFalse(seededAirportTariffs.stream().anyMatch(t -> "ALL".equalsIgnoreCase(t.getCity())));
    }

    @Test
    @DisplayName("Verify peak-time rules override ALL_DAY slabs with 15% hiked rates")
    void testPeakAndOffPeakResolution() {
        // Friday 05:00 (2am-8am peak), 0-20 km Sedan City -> Airport in Bangalore: 660 * 1.15 = 759.00
        Optional<AirportTariff> friPeak = service.findMatchingTariffFromList(
                seededAirportTariffs,
                "Bangalore", "Karnataka", "CITY_TO_AIRPORT", "Sedan", "Dzire", "4",
                15, LocalDate.of(2026, 12, 11), LocalTime.of(5, 0)
        );
        assertTrue(friPeak.isPresent());
        assertEquals(new BigDecimal("759.00"), friPeak.get().getCustomerFare());
        assertEquals(new BigDecimal("607.20"), friPeak.get().getVendorFare());

        // Friday 11:00 (off-peak), 0-20 km Sedan City -> Airport in Chennai: 550 * 1.15 = 632.50
        Optional<AirportTariff> friOffPeak = service.findMatchingTariffFromList(
                seededAirportTariffs,
                "Chennai", "Tamil Nadu", "CITY_TO_AIRPORT", "Sedan", "Dzire", "4",
                15, LocalDate.of(2026, 12, 11), LocalTime.of(11, 0)
        );
        assertTrue(friOffPeak.isPresent());
        assertEquals(new BigDecimal("632.50"), friOffPeak.get().getCustomerFare());

        // Monday 20:00 (5pm-12am peak), 21-30 km SUV Airport -> City in Mumbai: 1100 * 1.15 = 1265.00
        Optional<AirportTariff> monEveningSuv = service.findMatchingTariffFromList(
                seededAirportTariffs,
                "Mumbai", "Maharashtra", "AIRPORT_TO_CITY", "SUV", "Ertiga", "6",
                25, LocalDate.of(2026, 12, 14), LocalTime.of(20, 0)
        );
        assertTrue(monEveningSuv.isPresent());
        assertEquals(new BigDecimal("1265.00"), monEveningSuv.get().getCustomerFare());
    }
}
