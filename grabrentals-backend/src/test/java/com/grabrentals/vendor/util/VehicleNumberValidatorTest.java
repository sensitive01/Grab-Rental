package com.grabrentals.vendor.util;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class VehicleNumberValidatorTest {

    @Test
    void acceptsAndNormalizesValidIndianPlatesUpTo10Chars() {
        assertEquals("MH02AB1234", VehicleNumberValidator.normalizeAndValidate("mh 02 ab 1234"));
        assertEquals("KA01MJ5678", VehicleNumberValidator.normalizeAndValidate("KA-01-MJ-5678"));
        assertEquals("KA01A1234", VehicleNumberValidator.normalizeAndValidate("ka01a1234"));
        assertEquals("DL1CAB1234", VehicleNumberValidator.normalizeAndValidate("DL1CAB1234"));
        assertEquals("TN9B1234", VehicleNumberValidator.normalizeAndValidate("tn9b1234"));
        assertEquals("22BH1234AB", VehicleNumberValidator.normalizeAndValidate("22BH1234AB"));
    }

    @Test
    void rejectsInvalidOrOversizedPlates() {
        assertThrows(IllegalArgumentException.class, () -> VehicleNumberValidator.normalizeAndValidate("0000000099999000"));
        assertThrows(IllegalArgumentException.class, () -> VehicleNumberValidator.normalizeAndValidate("0000000099"));
        assertThrows(IllegalArgumentException.class, () -> VehicleNumberValidator.normalizeAndValidate("MH02AB12345"));
        assertThrows(IllegalArgumentException.class, () -> VehicleNumberValidator.normalizeAndValidate("ABCDEFGHIJ"));
        assertThrows(IllegalArgumentException.class, () -> VehicleNumberValidator.normalizeAndValidate("   "));
    }
}
