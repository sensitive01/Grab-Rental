package com.grabrentals.vendor.util;

import java.util.regex.Pattern;

/**
 * Normalizes and validates compact Indian vehicle registration plate numbers
 * (maximum 10 uppercase alphanumeric characters, e.g. MH02AB1234, 22BH1234AB).
 */
public final class VehicleNumberValidator {

    private static final Pattern INDIAN_PLATE_PATTERN =
            Pattern.compile("^(?:[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}|[0-9]{2}BH[0-9]{4}[A-Z]{1,2})$");

    private VehicleNumberValidator() {
    }

    public static String normalize(String rawPlate) {
        return rawPlate != null ? rawPlate.replaceAll("[^A-Za-z0-9]", "").toUpperCase() : "";
    }

    public static String normalizeAndValidate(String rawPlate) {
        String compact = normalize(rawPlate);
        if (compact.isBlank()) {
            throw new IllegalArgumentException("Vehicle plate number is required");
        }
        if (compact.length() > 10 || !INDIAN_PLATE_PATTERN.matcher(compact).matches()) {
            throw new IllegalArgumentException(
                    "Invalid vehicle plate number format. Use Indian registration format like MH02AB1234 (maximum 10 characters)."
            );
        }
        return compact;
    }
}
