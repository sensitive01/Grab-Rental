package com.grabrentals.tariff.config;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.grabrentals.tariff.entity.AirportTariff;
import com.grabrentals.tariff.repository.AirportTariffRepository;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

@Slf4j
@Component
@Order(5)
@RequiredArgsConstructor
public class AirportTariffSeeder implements CommandLineRunner {

    private final AirportTariffRepository airportTariffRepository;
    private final ObjectMapper objectMapper;

    @Value("${app.seed.airport-tariff.enabled:false}")
    private boolean seedAirportTariffEnabled;

    @Value("${app.seed.airport-tariff.force:false}")
    private boolean seedAirportTariffForce;

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class AirportRateRecord {
        private String category;
        private String modelName;
        private String seatingCapacity;
        private String tripDirection;
        private Integer minKm;
        private Integer maxKm;
        private BigDecimal customerFare;
        private BigDecimal extraKmRate;
        private String daysOfWeek;
        private String timeSlotType;
        private String timeRangeStart;
        private String timeRangeEnd;
        private String label;
    }

    public record AirportHub(String state, String city, String airportName) {}

    public static final List<AirportHub> AIRPORT_HUBS = List.of(
            new AirportHub("Karnataka", "Bangalore", "Kempegowda International Airport (BLR)"),
            new AirportHub("Tamil Nadu", "Chennai", "Chennai International Airport (MAA)"),
            new AirportHub("Tamil Nadu", "Coimbatore", "Coimbatore International Airport (CJB)"),
            new AirportHub("Tamil Nadu", "Madurai", "Madurai Airport (IXM)"),
            new AirportHub("Tamil Nadu", "Tiruchirappalli", "Tiruchirappalli International Airport (TRZ)"),
            new AirportHub("Tamil Nadu", "Salem", "Salem Airport (SXV)"),
            new AirportHub("Tamil Nadu", "Thoothukudi", "Tuticorin Airport (TCR)"),
            new AirportHub("Kerala", "Kochi", "Cochin International Airport (COK)"),
            new AirportHub("Kerala", "Kozhikode", "Calicut International Airport (CCJ)"),
            new AirportHub("Kerala", "Thiruvananthapuram", "Trivandrum International Airport (TRV)"),
            new AirportHub("Telangana", "Hyderabad", "Rajiv Gandhi International Airport (HYD)"),
            new AirportHub("Karnataka", "Mangalore", "Mangalore International Airport (IXE)"),
            new AirportHub("Goa", "Goa", "Goa International Airport (GOI / GOX)"),
            new AirportHub("Maharashtra", "Mumbai", "Chhatrapati Shivaji Maharaj Airport (BOM)"),
            new AirportHub("Delhi", "Delhi", "Indira Gandhi International Airport (DEL)")
    );

    @Override
    public void run(String... args) {
        if (!seedAirportTariffEnabled) {
            log.info("AirportTariffSeeder: Airport tariff seeding is disabled (SEED_AIRPORT_TARIFF_ENABLED=false).");
            return;
        }
        syncAirportRateCard(seedAirportTariffForce);
    }

    @Transactional
    public int syncAirportRateCard(boolean force) {
        long existingCount = airportTariffRepository.count();
        if (!force && existingCount > 0) {
            log.info("AirportTariffSeeder: Found {} existing airport_tariffs. Skipping automatic seeding.", existingCount);
            return 0;
        }

        List<AirportRateRecord> records = loadMatrixFromClasspath();
        if (records.isEmpty()) {
            return 0;
        }

        if (force && existingCount > 0) {
            log.info("AirportTariffSeeder: Clearing {} existing airport tariffs before force re-seed...", existingCount);
            airportTariffRepository.deleteAllInBatch();
        }

        List<AirportTariff> entities = buildEntitiesForAllHubs(records);
        airportTariffRepository.saveAll(entities);
        log.info("AirportTariffSeeder: Seeded {} airport tariff rules across {} airport cities.", entities.size(), AIRPORT_HUBS.size());
        return entities.size();
    }

    public List<AirportRateRecord> loadMatrixFromClasspath() {
        try {
            ClassPathResource res = new ClassPathResource("data/airport_pricing_matrix.json");
            if (!res.exists()) {
                log.warn("AirportTariffSeeder: airport_pricing_matrix.json not found in classpath. Skipping.");
                return List.of();
            }
            try (InputStream in = res.getInputStream()) {
                List<AirportRateRecord> list = objectMapper.readValue(in, new TypeReference<>() {});
                return list != null ? list : List.of();
            }
        } catch (Exception e) {
            log.error("AirportTariffSeeder: Failed to load airport_pricing_matrix.json: {}", e.getMessage(), e);
            return List.of();
        }
    }

    public List<AirportTariff> buildEntitiesForAllHubs(List<AirportRateRecord> records) {
        List<AirportTariff> entities = new ArrayList<>(AIRPORT_HUBS.size() * records.size());
        BigDecimal vendorShare = new BigDecimal("0.80");

        for (AirportHub hub : AIRPORT_HUBS) {
            for (AirportRateRecord r : records) {
                BigDecimal custFare = r.getCustomerFare().setScale(2, RoundingMode.HALF_UP);
                BigDecimal vendFare = custFare.multiply(vendorShare).setScale(2, RoundingMode.HALF_UP);
                BigDecimal extraKm = (r.getExtraKmRate() != null ? r.getExtraKmRate() : BigDecimal.ZERO)
                        .setScale(2, RoundingMode.HALF_UP);
                BigDecimal vendExtraKm = extraKm.multiply(vendorShare).setScale(2, RoundingMode.HALF_UP);

                String dirLabel = "CITY_TO_AIRPORT".equalsIgnoreCase(r.getTripDirection()) ? "Drop" : "Pickup";
                String title = String.format("%s %s %s (%d-%d km) - %s",
                        hub.city(), r.getCategory(), dirLabel, r.getMinKm(), r.getMaxKm(),
                        r.getLabel() != null ? r.getLabel() : "Standard Slab");

                entities.add(AirportTariff.builder()
                        .title(title)
                        .state(hub.state())
                        .city(hub.city())
                        .airportName(hub.airportName())
                        .tripDirection(r.getTripDirection())
                        .pricingType("REGULAR")
                        .category(r.getCategory())
                        .modelName(r.getModelName() != null && !r.getModelName().isBlank() ? r.getModelName().trim() : "ALL")
                        .seatingCapacity(r.getSeatingCapacity())
                        .fuelType("ALL")
                        .minKm(r.getMinKm())
                        .maxKm(r.getMaxKm())
                        .customerFare(custFare)
                        .vendorFare(vendFare)
                        .extraKmRate(extraKm)
                        .vendorExtraKmRate(vendExtraKm)
                        .daysOfWeek(r.getDaysOfWeek() != null ? r.getDaysOfWeek() : "ALL")
                        .timeSlotType(r.getTimeSlotType() != null ? r.getTimeSlotType() : "ALL_DAY")
                        .timeRangeStart(r.getTimeRangeStart())
                        .timeRangeEnd(r.getTimeRangeEnd())
                        .expiryType("NEVER")
                        .status("ACTIVE")
                        .tollIncluded(false)
                        .discountPercentage(BigDecimal.ZERO)
                        .petCharge(BigDecimal.ZERO)
                        .vendorPetCharge(BigDecimal.ZERO)
                        .build());
            }
        }
        return entities;
    }
}
