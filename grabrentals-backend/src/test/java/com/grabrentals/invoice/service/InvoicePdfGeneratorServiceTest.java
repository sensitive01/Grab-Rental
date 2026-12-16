package com.grabrentals.invoice.service;

import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.vendor.entity.Driver;
import com.grabrentals.user.entity.User;
import com.grabrentals.vendor.entity.Vehicle;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

class InvoicePdfGeneratorServiceTest {

    private InvoicePdfGeneratorService service;
    private Booking sampleBooking;

    @BeforeEach
    void setUp() {
        service = new InvoicePdfGeneratorService();

        User customer = User.builder()
                .name("Arun Kumar")
                .phone("+919876543210")
                .email("arun@example.com")
                .build();

        Vehicle vehicle = Vehicle.builder()
                .model("Toyota Innova Crysta")
                .vehicleNumber("KA-01-MJ-5678")
                .build();

        Driver driver = Driver.builder()
                .name("Suresh Raina")
                .phone("+919845012345")
                .build();

        sampleBooking = Booking.builder()
                .bookingReference("GRB-8921")
                .customer(customer)
                .passengerName("Arun Kumar")
                .passengerPhone("+919876543210")
                .pickupCity("Bangalore")
                .dropCity("Mysore")
                .tripType("ROUND_TRIP")
                .vehicleCategory("PRIME_SEDAN")
                .assignedVehicle(vehicle)
                .assignedDriver(driver)
                .pickupDateTime(LocalDateTime.now())
                .totalFare(new BigDecimal("5250.00"))
                .advancePaid(new BigDecimal("1000.00"))
                .dueAmount(new BigDecimal("4250.00"))
                .tollCharges(new BigDecimal("180.00"))
                .parkingCharges(new BigDecimal("50.00"))
                .driverAllowanceCharges(new BigDecimal("300.00"))
                .startKm(12450.0)
                .endKm(12790.0)
                .actualKm(340.0)
                .extraKm(40.0)
                .extraKmRate(new BigDecimal("14.00"))
                .extraKmCharge(new BigDecimal("560.00"))
                .status(BookingStatus.CONFIRMED)
                .build();
    }

    @Test
    @DisplayName("Scenario 1: Generate Booking Estimate PDF")
    void testScenario1EstimatePdf() {
        byte[] pdf = service.generatePdf(sampleBooking, 1);
        assertNotNull(pdf);
        assertTrue(pdf.length > 1000);
        // Verify PDF Header
        assertEquals('%', (char) pdf[0]);
        assertEquals('P', (char) pdf[1]);
        assertEquals('D', (char) pdf[2]);
        assertEquals('F', (char) pdf[3]);
        assertEquals('-', (char) pdf[4]);
    }

    @Test
    @DisplayName("Scenario 2: Generate Confirmed Duty Voucher PDF (No OTP)")
    void testScenario2ConfirmedVoucherPdf() {
        byte[] pdf = service.generatePdf(sampleBooking, 2);
        assertNotNull(pdf);
        assertTrue(pdf.length > 1000);
        assertEquals('%', (char) pdf[0]);
        assertEquals('P', (char) pdf[1]);
        assertEquals('D', (char) pdf[2]);
        assertEquals('F', (char) pdf[3]);
        assertEquals('-', (char) pdf[4]);
    }

    @Test
    @DisplayName("Scenario 3: Generate Final Tax Invoice PDF (SAC 9966)")
    void testScenario3FinalTaxInvoicePdf() {
        sampleBooking.setStatus(BookingStatus.COMPLETED);
        sampleBooking.setFinalTotalFare(new BigDecimal("6340.00"));
        sampleBooking.setFinalGst(new BigDecimal("302.00"));
        sampleBooking.setDueAmount(BigDecimal.ZERO);

        byte[] pdf = service.generatePdf(sampleBooking, 3);
        assertNotNull(pdf);
        assertTrue(pdf.length > 1000);
        assertEquals('%', (char) pdf[0]);
        assertEquals('P', (char) pdf[1]);
        assertEquals('D', (char) pdf[2]);
        assertEquals('F', (char) pdf[3]);
        assertEquals('-', (char) pdf[4]);
    }

    @Test
    @DisplayName("Verify Dynamic Customer Add-ons Extraction & PDF Generation for GR-2026-BAS8A")
    void testCustomerAddonsExtractionAndPdfGeneration() {
        Booking customBooking = Booking.builder()
                .bookingReference("GR-2026-BAS8A")
                .passengerName("Bharath Kumar")
                .passengerPhone("+919876543210")
                .pickupCity("Chennai")
                .dropCity("Bengaluru")
                .tripType("ONE_WAY")
                .vehicleCategory("SEDAN")
                .totalFare(new BigDecimal("6029.00"))
                .finalTotalFare(new BigDecimal("6029.00"))
                .advancePaid(new BigDecimal("5901.00"))
                .dueAmount(new BigDecimal("128.00"))
                .extraKm(6.0)
                .extraKmRate(new BigDecimal("12.00"))
                .extraKmCharge(new BigDecimal("72.00"))
                .tollCharges(new BigDecimal("50.00"))
                .specialInstructions("Vehicle: Sedan | BaseFare: ₹4152 | DriverAllowance: ₹415 | Taxes: ₹251 | Language Chauffeur (English) (₹199) | Luggage Carrier Added (₹249)")
                .status(BookingStatus.COMPLETED)
                .build();

        var addons = com.grabrentals.customer.dto.BookingResponse.extractAddons(customBooking);
        assertEquals(2, addons.size());
        assertEquals("language_chauffeur", addons.get(0).getId());
        assertEquals(new BigDecimal("199"), addons.get(0).getPrice());
        assertEquals("luggage_carrier", addons.get(1).getId());
        assertEquals(new BigDecimal("249"), addons.get(1).getPrice());

        // Generate PDF across all 3 scenarios
        for (int scenario = 1; scenario <= 3; scenario++) {
            byte[] pdfBytes = service.generatePdf(customBooking, scenario);
            assertNotNull(pdfBytes);
            assertTrue(pdfBytes.length > 1000);
            assertEquals("%PDF-", new String(pdfBytes, 0, 5));
        }
    }

    @Test
    @DisplayName("Scenario 2: Generate Confirmed Duty Voucher with Generic Vehicle and Noisy Cities (GR-2026-GRCGW)")
    void testScenario2GenericVehicleAndNoisyCities() {
        Vehicle genericVehicle = Vehicle.builder()
                .model("Commercial Vehicle")
                .vehicleNumber("MH89HY6543")
                .build();

        Driver driver = Driver.builder()
                .name("Dhaveethu")
                .phone("9994646822")
                .build();

        Booking booking = Booking.builder()
                .bookingReference("GR-2026-GRCGW")
                .passengerName("Bharath")
                .passengerPhone("+919345004690")
                .pickupCity("Chennai, Tamil Nadu, - 600026, Chennai")
                .dropCity("Bengaluru, Bangalore, Karnataka (City Center / Main Landmark), Bengaluru, Bangalore, Karnataka")
                .tripType("ONE_WAY")
                .vehicleCategory("SUV_6")
                .assignedVehicle(genericVehicle)
                .assignedDriver(driver)
                .pickupDateTime(LocalDateTime.of(2026, 11, 21, 13, 30))
                .totalFare(new BigDecimal("8231.00"))
                .advancePaid(BigDecimal.ZERO)
                .dueAmount(new BigDecimal("8231.00"))
                .specialInstructions("Distance: 343 km | Rate: 12")
                .status(BookingStatus.CONFIRMED)
                .build();

        byte[] pdf = service.generatePdf(booking, 2);
        assertNotNull(pdf);
        assertTrue(pdf.length > 1000);
        assertEquals("%PDF-", new String(pdf, 0, 5));
    }

    @Test
    @DisplayName("Scenarios 1 & 2 render Savaari-style Travel Itinerary while Scenario 3 remains Official Tax Invoice")
    void testScenario1And2TravelItineraryLayoutContent() throws Exception {
        Vehicle assignedVehicle = Vehicle.builder()
                .model("Toyota Etios")
                .vehicleNumber("KA01AB1234")
                .build();
        Driver assignedDriver = Driver.builder()
                .name("Ramesh Kumar")
                .phone("+91 9876543210")
                .build();

        Booking roundTrip = Booking.builder()
                .bookingReference("GR-2026-ITIN01")
                .passengerName("Arun Bharath")
                .passengerPhone("+91 9345004690")
                .tripType("ROUND_TRIP")
                .pickupCity("Bengaluru")
                .dropCity("Mysuru")
                .stops("[\"Ramanagara\"]")
                .pickupAddress("Nagarbhavi 2nd Stage, Bengaluru, Karnataka, India")
                .pickupPincode("560072")
                .pickupDateTime(LocalDateTime.of(2026, 12, 1, 7, 0))
                .returnDateTime(LocalDateTime.of(2026, 12, 3, 21, 0))
                .vehicleCategory("SEDAN")
                .extraKmRate(new BigDecimal("12.50"))
                .totalFare(new BigDecimal("8892.00"))
                .advancePaid(BigDecimal.ZERO)
                .dueAmount(new BigDecimal("8892.00"))
                .specialInstructions("Vehicle: Dzire, Etios or similar | Distance: 600 km | Rate: ₹11.89/km | BaseFare: ₹7134 | DriverAllowance: ₹1086 | Taxes: ₹423 (5% GST) | Rental Days: 3 Days | New Car Guarantee (₹249)")
                .status(BookingStatus.CONFIRMED)
                .assignedVehicle(assignedVehicle)
                .assignedDriver(assignedDriver)
                .build();

        // Scenario 1 -> Travel Itinerary
        byte[] s1Pdf = service.generatePdf(roundTrip, 1);
        assertEquals("%PDF-", new String(s1Pdf, 0, 5));
        String s1Text;
        try (com.lowagie.text.pdf.PdfReader reader = new com.lowagie.text.pdf.PdfReader(s1Pdf)) {
            com.lowagie.text.pdf.parser.PdfTextExtractor extractor = new com.lowagie.text.pdf.parser.PdfTextExtractor(reader);
            StringBuilder sb = new StringBuilder();
            for (int p = 1; p <= reader.getNumberOfPages(); p++) {
                sb.append(extractor.getTextFromPage(p)).append("\n");
            }
            s1Text = sb.toString();
        }
        assertTrue(s1Text.contains("Travel Itinerary"));
        assertTrue(s1Text.contains("Booking Details:"));
        assertTrue(s1Text.contains("GR-2026-ITIN01"));
        assertTrue(s1Text.contains("560072"));
        assertTrue(s1Text.contains("3 Dec 2026"));
        assertTrue(s1Text.contains("Ramanagara"));
        assertTrue(s1Text.contains("600 km Round Trip"));
        assertTrue(s1Text.contains("Billing Details:"));
        assertTrue(s1Text.contains("Rs. 8,892 (Inclusive of taxes)"));
        assertTrue(s1Text.contains("Special Services"));
        assertTrue(s1Text.contains("GST (5%)"));
        assertTrue(s1Text.contains("Important T&C:"));
        assertTrue(s1Text.contains("grabrentals2016@gmail.com"));
        assertTrue(s1Text.contains("+91 9071 100 200"));

        // Scenario 2 -> Travel Itinerary with Assigned Vehicle & Chauffeur
        byte[] s2Pdf = service.generatePdf(roundTrip, 2);
        String s2Text;
        try (com.lowagie.text.pdf.PdfReader reader = new com.lowagie.text.pdf.PdfReader(s2Pdf)) {
            com.lowagie.text.pdf.parser.PdfTextExtractor extractor = new com.lowagie.text.pdf.parser.PdfTextExtractor(reader);
            s2Text = extractor.getTextFromPage(1);
        }
        assertTrue(s2Text.contains("Travel Itinerary"));
        assertFalse(s2Text.contains("Confirmed Travel Itinerary"));
        assertTrue(s2Text.contains("KA01AB1234"));
        assertTrue(s2Text.contains("Ramesh Kumar"));

        // Scenario 3 -> Unified Option 2 Official Tax Invoice
        roundTrip.setStatus(BookingStatus.COMPLETED);
        roundTrip.setStartKm(12000.0);
        roundTrip.setEndKm(12615.0);
        roundTrip.setActualKm(615.0);
        roundTrip.setExtraKm(15.0);
        roundTrip.setExtraKmCharge(new BigDecimal("187.50"));
        roundTrip.setFinalTotalFare(new BigDecimal("9089.00"));
        byte[] s3Pdf = service.generatePdf(roundTrip, 3);
        String s3Text;
        try (com.lowagie.text.pdf.PdfReader reader = new com.lowagie.text.pdf.PdfReader(s3Pdf)) {
            com.lowagie.text.pdf.parser.PdfTextExtractor extractor = new com.lowagie.text.pdf.parser.PdfTextExtractor(reader);
            StringBuilder sb = new StringBuilder();
            for (int p = 1; p <= reader.getNumberOfPages(); p++) {
                sb.append(extractor.getTextFromPage(p)).append("\n");
            }
            s3Text = sb.toString();
        }
        assertTrue(s3Text.contains("OFFICIAL TAX INVOICE (SAC: 9966)"));
        assertFalse(s3Text.contains("SAC Code"));
        assertTrue(s3Text.contains("Grab Rentals"));
        assertFalse(s3Text.contains("Technologies Pvt. Ltd."));
        assertTrue(s3Text.contains("Invoice No: INV-GR2026ITIN01"));
        assertTrue(s3Text.contains("Ramanagara"));
        assertTrue(s3Text.contains("560072"));
        assertTrue(s3Text.contains("Taxable Value"));
        assertTrue(s3Text.contains("Total GST (5%)"));
        assertFalse(s3Text.contains("2.5% CGST"));
        assertTrue(s3Text.contains("Final Settled Balance: Rs. 0.00"));
        assertTrue(s3Text.contains("grabrentals2016@gmail.com"));

        // Plain Round Trip (Bangalore -> Chennai -> Bangalore, no intermediate stops)
        Booking blrCheRoundTrip = Booking.builder()
                .bookingReference("GR-2026-RTBLR")
                .passengerName("Arun")
                .passengerPhone("+91 9345004690")
                .tripType("ROUND_TRIP")
                .pickupCity("Bangalore, Karnataka")
                .dropCity("Chennai, Tamil Nadu")
                .pickupDateTime(LocalDateTime.of(2026, 12, 5, 6, 0))
                .returnDateTime(LocalDateTime.of(2026, 12, 7, 22, 0))
                .vehicleCategory("SEDAN")
                .totalFare(new BigDecimal("9500.00"))
                .finalTotalFare(new BigDecimal("9500.00"))
                .status(BookingStatus.COMPLETED)
                .build();

        for (int sc = 1; sc <= 3; sc++) {
            byte[] pdfBytes = service.generatePdf(blrCheRoundTrip, sc);
            String text;
            try (com.lowagie.text.pdf.PdfReader reader = new com.lowagie.text.pdf.PdfReader(pdfBytes)) {
                com.lowagie.text.pdf.parser.PdfTextExtractor extractor = new com.lowagie.text.pdf.parser.PdfTextExtractor(reader);
                StringBuilder sb = new StringBuilder();
                for (int p = 1; p <= reader.getNumberOfPages(); p++) {
                    sb.append(extractor.getTextFromPage(p)).append("\n");
                }
                text = sb.toString();
            }
            assertTrue(text.contains("Bangalore - Chennai - Bangalore"), "Scenario " + sc + " missing return loop route");
        }

        // Real-world street address in pickup_city & short pickup_address (GR-2026-MAVQD case)
        Booking streetRoundTrip = Booking.builder()
                .bookingReference("GR-2026-MAVQD")
                .passengerName("Bharath Kumar")
                .passengerPhone("+91 8884038866")
                .tripType("ROUND_TRIP")
                .pickupCity("7,  Alagiri Nagar Main Rd, Thiru Nagar Colony, Chennai, Tamil Nadu")
                .pickupAddress("Chennai, Tamil Nadu, India")
                .pickupPincode("600026")
                .dropCity("Bengaluru, Bangalore, Karnataka")
                .dropAddress("Bengaluru, Karnataka, India")
                .pickupDateTime(LocalDateTime.of(2027, 1, 9, 17, 7))
                .returnDateTime(LocalDateTime.of(2027, 1, 10, 22, 0))
                .vehicleCategory("SUV")
                .totalFare(new BigDecimal("9682.00"))
                .finalTotalFare(new BigDecimal("9682.00"))
                .status(BookingStatus.CONFIRMED)
                .build();

        byte[] mavqdPdf = service.generatePdf(streetRoundTrip, 1);
        String mavqdText;
        try (com.lowagie.text.pdf.PdfReader reader = new com.lowagie.text.pdf.PdfReader(mavqdPdf)) {
            com.lowagie.text.pdf.parser.PdfTextExtractor extractor = new com.lowagie.text.pdf.parser.PdfTextExtractor(reader);
            StringBuilder sb = new StringBuilder();
            for (int p = 1; p <= reader.getNumberOfPages(); p++) {
                sb.append(extractor.getTextFromPage(p)).append("\n");
            }
            mavqdText = sb.toString();
        }
        String mavqdNorm = mavqdText.replaceAll("\\s+", " ");
        assertTrue(mavqdNorm.contains("7, Alagiri Nagar Main Rd, Thiru Nagar Colony, Chennai, Tamil Nadu (Pin: 600026)"));
        assertTrue(mavqdNorm.contains("Drop Location:"));
        assertTrue(mavqdNorm.contains("Bengaluru, Bangalore, Karnataka"));
        assertTrue(mavqdNorm.contains("Chennai - Bangalore - Chennai"));
        assertFalse(mavqdNorm.contains("7 - "));
        assertFalse(mavqdNorm.contains("7 \u2014 "));
    }

    @Test
    @DisplayName("Verify Travel Itinerary parses FASTag Toll, DriverAllowance, and Diesel Vehicle add-on accurately")
    void testTravelItineraryTollDriverAllowanceAndDieselAddon() throws Exception {
        Booking booking = Booking.builder()
                .bookingReference("GR-2026-X8XTS")
                .passengerName("Bharath")
                .passengerPhone("+919345004690")
                .pickupCity("Bengaluru")
                .dropCity("Chennai")
                .tripType("ONE_WAY")
                .vehicleCategory("SUV")
                .totalFare(new BigDecimal("9359.00"))
                .finalTotalFare(new BigDecimal("9359.00"))
                .specialInstructions("Vehicle: Innova Crysta | Fuel: CNG | Distance: 341 km | FASTag Toll: ₹525 | Rate: ₹21/km | ExtraKM: ₹21/km | BaseFare: ₹7161 | DriverAllowance: ₹716 (Driver Allowance) | Taxes: ₹409 (GST (5%)) | Less than 3 years Old Vehicle (₹299) | Diesel Vehicle (₹249)")
                .status(BookingStatus.CONFIRMED)
                .build();

        var addons = com.grabrentals.customer.dto.BookingResponse.extractAddons(booking);
        assertEquals(4, addons.size());
        assertEquals(new BigDecimal("299"), addons.stream().filter(a -> "less_than_3_years".equals(a.getId())).findFirst().orElseThrow().getPrice());
        assertEquals(new BigDecimal("249"), addons.stream().filter(a -> "diesel_vehicle".equals(a.getId())).findFirst().orElseThrow().getPrice());
        assertEquals(new BigDecimal("525"), addons.stream().filter(a -> "expressway".equals(a.getId())).findFirst().orElseThrow().getPrice());
        assertEquals(new BigDecimal("716"), addons.stream().filter(a -> "driver_allowance".equals(a.getId())).findFirst().orElseThrow().getPrice());

        byte[] pdfBytes = service.generatePdf(booking, 1);
        String text;
        try (com.lowagie.text.pdf.PdfReader reader = new com.lowagie.text.pdf.PdfReader(pdfBytes)) {
            com.lowagie.text.pdf.parser.PdfTextExtractor extractor = new com.lowagie.text.pdf.parser.PdfTextExtractor(reader);
            StringBuilder sb = new StringBuilder();
            for (int p = 1; p <= reader.getNumberOfPages(); p++) {
                sb.append(extractor.getTextFromPage(p)).append("\n");
            }
            text = sb.toString().replaceAll("\\s+", " ");
        }
        assertTrue(text.contains("Rs. 7,161"), "Base Fare should be Rs. 7,161 but was: " + text);
        assertTrue(text.contains("Diesel Vehicle"), "Travel Itinerary should list Diesel Vehicle");
        assertTrue(text.contains("Rs. 249"), "Travel Itinerary should list Rs. 249 for Diesel Vehicle");
        assertTrue(text.contains("Rs. 525"), "Travel Itinerary should list Rs. 525 for FASTag Highway Tolls");
        assertTrue(text.contains("Rs. 716"), "Travel Itinerary should list Rs. 716 for Driver Allowance");
    }
}
