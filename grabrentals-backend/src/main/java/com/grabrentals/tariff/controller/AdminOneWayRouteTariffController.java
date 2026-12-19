package com.grabrentals.tariff.controller;

import com.grabrentals.common.response.ApiResponse;
import com.grabrentals.tariff.dto.OneWayRouteTariffRequest;
import com.grabrentals.tariff.dto.OneWayRouteTariffResponse;
import com.grabrentals.tariff.service.OneWayRouteTariffService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/one-way-routes")
@RequiredArgsConstructor
public class AdminOneWayRouteTariffController {

    private final OneWayRouteTariffService service;

    @GetMapping
    public ResponseEntity<ApiResponse<List<OneWayRouteTariffResponse>>> getAll(
            @RequestParam(required = false) String fromCity,
            @RequestParam(required = false) String toCity,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String pricingType,
            @RequestParam(required = false) String status
    ) {
        List<OneWayRouteTariffResponse> list = service.getAllRoutes(fromCity, toCity, category, pricingType, status);
        return ResponseEntity.ok(ApiResponse.success("One-way route tariffs retrieved successfully", list));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<OneWayRouteTariffResponse>> getById(@PathVariable UUID id) {
        return ResponseEntity.ok(ApiResponse.success("One-way route tariff retrieved", service.getById(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<OneWayRouteTariffResponse>> saveOrUpdate(
            @Valid @RequestBody OneWayRouteTariffRequest request
    ) {
        OneWayRouteTariffResponse saved = service.saveOrUpdate(request);
        return ResponseEntity.ok(ApiResponse.success("One-way route tariff saved successfully", saved));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<OneWayRouteTariffResponse>> update(
            @PathVariable UUID id,
            @Valid @RequestBody OneWayRouteTariffRequest request
    ) {
        request.setId(id);
        OneWayRouteTariffResponse saved = service.saveOrUpdate(request);
        return ResponseEntity.ok(ApiResponse.success("One-way route tariff updated successfully", saved));
    }

    @PutMapping("/{id}/status")
    public ResponseEntity<ApiResponse<OneWayRouteTariffResponse>> toggleStatus(
            @PathVariable UUID id,
            @RequestBody Map<String, String> body
    ) {
        String status = body.getOrDefault("status", "ACTIVE");
        OneWayRouteTariffResponse updated = service.toggleStatus(id, status);
        return ResponseEntity.ok(ApiResponse.success("Status updated to " + status, updated));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable UUID id) {
        service.delete(id);
        return ResponseEntity.ok(ApiResponse.success("One-way route tariff deleted successfully", null));
    }
}
