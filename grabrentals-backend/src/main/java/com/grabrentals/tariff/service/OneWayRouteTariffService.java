package com.grabrentals.tariff.service;

import com.grabrentals.common.exception.BadRequestException;
import com.grabrentals.common.exception.ResourceNotFoundException;
import com.grabrentals.tariff.dto.OneWayRouteTariffRequest;
import com.grabrentals.tariff.dto.OneWayRouteTariffResponse;
import com.grabrentals.tariff.entity.OneWayRouteTariff;
import com.grabrentals.tariff.repository.OneWayRouteTariffRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class OneWayRouteTariffService {

    private final OneWayRouteTariffRepository repository;

    @Transactional(readOnly = true)
    public List<OneWayRouteTariffResponse> getAllRoutes(
            String fromCity,
            String toCity,
            String category,
            String pricingType,
            String status
    ) {
        String normFrom = normalizeCity(fromCity);
        String normTo = normalizeCity(toCity);
        String normCat = category != null ? category.trim().toLowerCase() : "";
        String normType = pricingType != null ? pricingType.trim().toUpperCase() : "";
        String normStatus = status != null ? status.trim().toUpperCase() : "";

        return repository.findAllByOrderByCreatedAtDesc().stream()
                .filter(t -> normFrom.isEmpty() || normalizeCity(t.getFromCity()).contains(normFrom))
                .filter(t -> normTo.isEmpty() || normalizeCity(t.getToCity()).contains(normTo))
                .filter(t -> normCat.isEmpty() || (t.getCategory() != null && t.getCategory().toLowerCase().contains(normCat)))
                .filter(t -> normType.isEmpty() || (t.getPricingType() != null && t.getPricingType().equalsIgnoreCase(normType)))
                .filter(t -> normStatus.isEmpty() || (t.getStatus() != null && t.getStatus().equalsIgnoreCase(normStatus)))
                .map(OneWayRouteTariffResponse::fromEntity)
                .toList();
    }

    @Transactional(readOnly = true)
    public OneWayRouteTariffResponse getById(UUID id) {
        OneWayRouteTariff entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("One-way route tariff not found: " + id));
        return OneWayRouteTariffResponse.fromEntity(entity);
    }

    @Transactional
    public OneWayRouteTariffResponse saveOrUpdate(OneWayRouteTariffRequest req) {
        OneWayRouteTariff entity = req.getId() != null
                ? repository.findById(req.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("One-way route tariff not found: " + req.getId()))
                : new OneWayRouteTariff();

        entity.setFromCity(req.getFromCity().trim());
        entity.setFromState(req.getFromState() != null ? req.getFromState().trim() : null);
        entity.setToCity(req.getToCity().trim());
        entity.setToState(req.getToState() != null ? req.getToState().trim() : null);
        entity.setBidirectional(Boolean.TRUE.equals(req.getBidirectional()));
        entity.setPricingType(req.getPricingType() != null && !req.getPricingType().isBlank()
                ? req.getPricingType().trim().toUpperCase() : "REGULAR");
        String cleanModel = (req.getModelName() != null && !req.getModelName().isBlank())
                ? req.getModelName().trim() : "ALL";
        String cleanFuel = req.getFuelType() != null ? req.getFuelType().trim() : "";
        String cleanSeats = req.getSeatingCapacity() != null ? req.getSeatingCapacity().trim() : "";
        if (cleanFuel.isEmpty() || "ALL".equalsIgnoreCase(cleanFuel)
                || cleanSeats.isEmpty() || "ALL".equalsIgnoreCase(cleanSeats)) {
            throw new BadRequestException("Specific Fuel Type and Seating Capacity are required (ALL is not allowed).");
        }

        BigDecimal customerFare = req.getCustomerFare();
        BigDecimal vendorPct = req.getVendorPercentage();
        BigDecimal vendorFare = req.getVendorFare();
        if (vendorFare == null && vendorPct != null) {
            vendorFare = customerFare.multiply(vendorPct)
                    .divide(new BigDecimal("100"), 0, RoundingMode.HALF_UP);
        } else if (vendorFare == null) {
            throw new BadRequestException("Vendor fare or vendor percentage is required.");
        }
        if (vendorPct == null && customerFare.compareTo(BigDecimal.ZERO) > 0) {
            vendorPct = vendorFare.multiply(new BigDecimal("100"))
                    .divide(customerFare, 2, RoundingMode.HALF_UP);
        }

        entity.setCategory(req.getCategory().trim());
        entity.setModelName(cleanModel);
        entity.setFuelType(cleanFuel);
        entity.setSeatingCapacity(cleanSeats);
        entity.setCustomerFare(customerFare);
        entity.setVendorFare(vendorFare);
        entity.setVendorPercentage(vendorPct);
        entity.setIncludedKm(req.getIncludedKm());
        entity.setExtraKmRate(req.getExtraKmRate());
        entity.setVendorExtraKmRate(req.getVendorExtraKmRate() != null ? req.getVendorExtraKmRate() : BigDecimal.ZERO);
        entity.setDiscountPercentage(req.getDiscountPercentage() != null ? req.getDiscountPercentage() : BigDecimal.ZERO);
        entity.setSeasonName(req.getSeasonName() != null ? req.getSeasonName().trim() : null);
        entity.setStartDate(req.getStartDate());
        entity.setEndDate(req.getEndDate());
        entity.setStatus(req.getStatus() != null && !req.getStatus().isBlank()
                ? req.getStatus().trim().toUpperCase() : "ACTIVE");

        return OneWayRouteTariffResponse.fromEntity(repository.save(entity));
    }

    @Transactional
    public OneWayRouteTariffResponse toggleStatus(UUID id, String status) {
        OneWayRouteTariff entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("One-way route tariff not found: " + id));
        entity.setStatus(status != null && !status.isBlank() ? status.trim().toUpperCase() : "ACTIVE");
        return OneWayRouteTariffResponse.fromEntity(repository.save(entity));
    }

    @Transactional
    public void delete(UUID id) {
        if (!repository.existsById(id)) {
            throw new ResourceNotFoundException("One-way route tariff not found: " + id);
        }
        repository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public Optional<OneWayRouteTariff> findMatchingRouteTariff(
            String fromCity,
            String toCity,
            String category,
            String modelName,
            String fuelType,
            LocalDate pickupDate
    ) {
        String normFrom = normalizeCity(fromCity);
        String normTo = normalizeCity(toCity);
        if (normFrom.isEmpty() || normTo.isEmpty()) {
            return Optional.empty();
        }

        LocalDate checkDate = pickupDate != null ? pickupDate : LocalDate.now();
        String normCat = normalizeCategory(category);
        String normModel = normalizeModel(modelName);
        String normFuel = fuelType != null ? fuelType.trim().toLowerCase() : "";

        OneWayRouteTariff best = null;
        int bestScore = -1;

        for (OneWayRouteTariff t : repository.findByStatusOrderByFromCityAscToCityAsc("ACTIVE")) {
            String tFrom = normalizeCity(t.getFromCity());
            String tTo = normalizeCity(t.getToCity());

            boolean forward = tFrom.equals(normFrom) && tTo.equals(normTo);
            boolean reverse = Boolean.TRUE.equals(t.getBidirectional()) && tFrom.equals(normTo) && tTo.equals(normFrom);
            if (!forward && !reverse) {
                continue;
            }

            if (!matchesCategory(t.getCategory(), normCat, normModel)) {
                continue;
            }

            String tModel = normalizeModel(t.getModelName());
            if (!tModel.equals("all") && !tModel.equals(normModel)) {
                continue;
            }

            String tFuel = t.getFuelType() != null ? t.getFuelType().trim().toLowerCase() : "all";
            if (!tFuel.equals("all") && !tFuel.equals(normFuel)) {
                continue;
            }

            boolean isSeasonal = "SEASONAL".equalsIgnoreCase(t.getPricingType());
            if (isSeasonal) {
                if (t.getStartDate() != null && checkDate.isBefore(t.getStartDate())) continue;
                if (t.getEndDate() != null && checkDate.isAfter(t.getEndDate())) continue;
            }

            int score = 0;
            if (isSeasonal) score += 100;
            if (!tModel.equals("all")) score += 20;
            if (!tFuel.equals("all")) score += 10;
            if (forward) score += 2;

            if (score > bestScore) {
                bestScore = score;
                best = t;
            }
        }

        return Optional.ofNullable(best);
    }

    public static String normalizeCity(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String first = raw.split(",")[0].trim().toLowerCase();
        if (first.equals("bengaluru")) return "bangalore";
        if (first.equals("mysuru")) return "mysore";
        if (first.equals("madras")) return "chennai";
        if (first.equals("bombay")) return "mumbai";
        if (first.equals("cochin")) return "kochi";
        if (first.equals("trivandrum")) return "thiruvananthapuram";
        if (first.equals("pondicherry")) return "puducherry";
        return first;
    }

    private boolean matchesCategory(String tariffCategory, String normConfigCat, String normModel) {
        String tCat = normalizeCategory(tariffCategory);
        if (normModel.contains("innova") && normModel.contains("crysta")) {
            return "innovacrysta".equals(tCat);
        }
        if (normModel.contains("innova") && !normModel.contains("crysta") && !normModel.contains("hycross")) {
            return "innova".equals(tCat);
        }
        return tCat.equals(normConfigCat);
    }

    private String normalizeCategory(String raw) {
        if (raw == null) return "";
        return raw.trim().toLowerCase().replaceAll("[^a-z0-9]+", "");
    }

    private String normalizeModel(String raw) {
        if (raw == null || raw.isBlank()) return "all";
        return raw.replaceAll("\\s*\\(EV\\)", "").trim().toLowerCase();
    }
}
