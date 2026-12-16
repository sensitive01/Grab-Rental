package com.grabrentals.invoice.service;

import com.grabrentals.customer.dto.BookingAddonItem;
import com.grabrentals.customer.dto.BookingResponse;
import com.grabrentals.customer.entity.Booking;
import com.lowagie.text.*;
import com.lowagie.text.Font;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
public class InvoicePdfGeneratorService {

    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd MMM yyyy");
    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("hh:mm a");
    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a");

    /**
     * Generates an authentic A4 PDF document for the given booking and scenario.
     * Scenario 1: Initial Booking Estimate Bill
     * Scenario 2: Confirmed Duty Voucher & Slip (Strictly NO OTP)
     * Scenario 3: Final Settlement Tax Invoice (SAC 9966)
     */
    public byte[] generatePdf(Booking booking, int scenario) {
        if (booking == null) {
            throw new IllegalArgumentException("Booking entity cannot be null for PDF generation");
        }

        if (scenario == 1 || scenario == 2) {
            return generateTravelItineraryPdf(booking, scenario);
        }

        return generateFinalTaxInvoicePdf(booking);
    }

    private byte[] generateFinalTaxInvoicePdf(Booking booking) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document document = new Document(PageSize.A4, 34, 34, 24, 24);
            PdfWriter.getInstance(document, baos);
            document.open();

            // Option 2 Grab Rentals Unified Color Palette
            Color midnightNavy = new Color(15, 23, 42);      // #0F172A
            Color electricBlue = new Color(0, 130, 254);     // #0082FE
            Color footerSkyBlue = new Color(56, 189, 248);   // #38BDF8
            Color sectionSlate = new Color(241, 245, 249);   // #F1F5F9
            Color lightBg = new Color(248, 250, 252);        // #F8FAFC
            Color borderColor = new Color(226, 232, 240);    // #E2E8F0
            Color slate700 = new Color(51, 65, 85);
            Color slate500 = new Color(100, 116, 139);
            Color emerald700 = new Color(4, 120, 87);
            Color footerSubtle = new Color(226, 232, 240);

            Font brandDarkFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, midnightNavy);
            Font docTitleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12.5f, midnightNavy);
            Font smallLabelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, slate500);
            Font normalFont = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, slate700);
            Font normalBoldFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, midnightNavy);
            Font metaFont = FontFactory.getFont(FontFactory.HELVETICA, 8, slate500);
            Font tableHeadFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, midnightNavy);
            Font settledFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, emerald700);

            String bRef = booking.getBookingReference() != null ? booking.getBookingReference() : "GRB1025";
            String invNum = booking.getInvoiceNumber() != null ? booking.getInvoiceNumber() : ("INV-" + bRef.replaceAll("[^A-Za-z0-9]", ""));
            String customerName = resolveCustomerName(booking);
            String customerPhone = resolveCustomerPhone(booking);
            String instructions = booking.getSpecialInstructions() != null ? booking.getSpecialInstructions() : "";

            List<BookingAddonItem> addons = BookingResponse.extractAddons(booking);
            BigDecimal addonsTotal = BigDecimal.ZERO;
            for (BookingAddonItem a : addons) {
                if (a.getPrice() != null) {
                    addonsTotal = addonsTotal.add(a.getPrice());
                }
            }

            BigDecimal extraKmCharge = (booking.getExtraKmCharge() != null && booking.getExtraKmCharge().compareTo(BigDecimal.ZERO) > 0)
                    ? booking.getExtraKmCharge() : BigDecimal.ZERO;
            BigDecimal tolls = (booking.getTollCharges() != null && booking.getTollCharges().compareTo(BigDecimal.ZERO) > 0)
                    ? booking.getTollCharges() : BigDecimal.ZERO;
            BigDecimal permits = (booking.getPermitCharges() != null && booking.getPermitCharges().compareTo(BigDecimal.ZERO) > 0)
                    ? booking.getPermitCharges() : BigDecimal.ZERO;
            BigDecimal parking = (booking.getParkingCharges() != null && booking.getParkingCharges().compareTo(BigDecimal.ZERO) > 0)
                    ? booking.getParkingCharges() : BigDecimal.ZERO;
            boolean isAirportBooking = booking.getTripType() != null && booking.getTripType().toUpperCase().contains("AIRPORT");
            BigDecimal allowance = (!isAirportBooking && booking.getDriverAllowanceCharges() != null && booking.getDriverAllowanceCharges().compareTo(BigDecimal.ZERO) > 0)
                    ? booking.getDriverAllowanceCharges() : BigDecimal.ZERO;
            BigDecimal other = (booking.getOtherCharges() != null && booking.getOtherCharges().compareTo(BigDecimal.ZERO) > 0)
                    ? booking.getOtherCharges() : BigDecimal.ZERO;

            BigDecimal totalExtrasBeforeGst = extraKmCharge.add(tolls).add(permits).add(parking).add(allowance).add(other);
            BigDecimal extrasGst = totalExtrasBeforeGst.multiply(new BigDecimal("0.05")).setScale(0, RoundingMode.HALF_UP);
            BigDecimal tripClosingExtrasTotal = totalExtrasBeforeGst.add(extrasGst);

            BigDecimal initialBookedFare;
            if (booking.getFinalTotalFare() != null && tripClosingExtrasTotal.compareTo(BigDecimal.ZERO) > 0) {
                initialBookedFare = booking.getFinalTotalFare().subtract(tripClosingExtrasTotal).max(BigDecimal.ZERO);
            } else if (booking.getTotalFare() != null) {
                initialBookedFare = booking.getTotalFare();
            } else {
                initialBookedFare = new BigDecimal("4500");
            }

            BigDecimal totalFare = booking.getFinalTotalFare() != null
                    ? booking.getFinalTotalFare()
                    : (tripClosingExtrasTotal.compareTo(BigDecimal.ZERO) > 0
                        ? initialBookedFare.add(tripClosingExtrasTotal)
                        : initialBookedFare);

            BigDecimal baseRentalFare = initialBookedFare.subtract(addonsTotal).max(BigDecimal.ZERO);
            BigDecimal advancePaid = booking.getAdvancePaid() != null ? booking.getAdvancePaid() : BigDecimal.ZERO;

            BigDecimal parsedTaxes = parseInstructionNumber(instructions, "Taxes:\\s*(?:Rs\\.?|₹)?\\s*([\\d,]+(?:\\.\\d+)?)");
            BigDecimal initialGst = (parsedTaxes != null && parsedTaxes.compareTo(BigDecimal.ZERO) > 0)
                    ? parsedTaxes.setScale(0, RoundingMode.HALF_UP)
                    : initialBookedFare.multiply(new BigDecimal("5")).divide(new BigDecimal("105"), 0, RoundingMode.HALF_UP);
            BigDecimal totalGstIncluded = initialGst.add(extrasGst);
            BigDecimal taxableSubtotal = totalFare.subtract(totalGstIncluded).max(BigDecimal.ZERO);

            // 1. Crisp White Branded Header framed with Midnight Navy Top & Electric Blue Bottom
            PdfPTable headerWrapper = new PdfPTable(1);
            headerWrapper.setWidthPercentage(100);
            PdfPCell headerOuterCell = new PdfPCell();
            headerOuterCell.setBackgroundColor(Color.WHITE);
            headerOuterCell.setBorder(Rectangle.TOP | Rectangle.BOTTOM);
            headerOuterCell.setBorderWidthTop(4f);
            headerOuterCell.setBorderColorTop(midnightNavy);
            headerOuterCell.setBorderWidthBottom(1.8f);
            headerOuterCell.setBorderColorBottom(electricBlue);
            headerOuterCell.setPaddingTop(10f);
            headerOuterCell.setPaddingBottom(10f);
            headerOuterCell.setPaddingLeft(4f);
            headerOuterCell.setPaddingRight(4f);

            PdfPTable headerTable = new PdfPTable(2);
            headerTable.setWidthPercentage(100);
            headerTable.setWidths(new float[]{56, 44});

            PdfPCell leftHeader = new PdfPCell();
            leftHeader.setBorder(Rectangle.NO_BORDER);
            Image logo = loadBrandLogo();
            if (logo != null) {
                logo.scaleToFit(108f, 36f);
                logo.setAlignment(Element.ALIGN_LEFT);
                leftHeader.addElement(logo);
            } else {
                leftHeader.addElement(new Paragraph("GRAB RENTALS", brandDarkFont));
            }
            Paragraph corpP = new Paragraph("Grab Rentals", normalBoldFont);
            corpP.setSpacingBefore(3f);
            leftHeader.addElement(corpP);
            leftHeader.addElement(new Paragraph("GSTIN: 29AABCG7890F1Z2 • Place of Supply: Karnataka (29)", metaFont));
            leftHeader.addElement(new Paragraph("Helpline: +91 9071 100 200 • grabrentals2016@gmail.com", metaFont));
            headerTable.addCell(leftHeader);

            PdfPCell rightHeader = new PdfPCell();
            rightHeader.setBorder(Rectangle.NO_BORDER);
            rightHeader.setHorizontalAlignment(Element.ALIGN_RIGHT);
            rightHeader.setVerticalAlignment(Element.ALIGN_MIDDLE);

            Paragraph docTitlePara = new Paragraph("OFFICIAL TAX INVOICE (SAC: 9966)", docTitleFont);
            docTitlePara.setAlignment(Element.ALIGN_RIGHT);
            rightHeader.addElement(docTitlePara);

            Paragraph badgePara = new Paragraph("TAX INVOICE • COMPLETED & SETTLED",
                    FontFactory.getFont(FontFactory.HELVETICA_BOLD, 7.5f, electricBlue));
            badgePara.setAlignment(Element.ALIGN_RIGHT);
            badgePara.setSpacingAfter(4f);
            rightHeader.addElement(badgePara);

            LocalDateTime invoiceDt = booking.getReturnDateTime() != null ? booking.getReturnDateTime()
                    : (booking.getPickupDateTime() != null ? booking.getPickupDateTime() : LocalDateTime.now());
            Paragraph refPara = new Paragraph();
            refPara.setAlignment(Element.ALIGN_RIGHT);
            refPara.setLeading(12f);
            refPara.add(new Chunk("Invoice No: " + invNum + "\n", normalBoldFont));
            refPara.add(new Chunk("Booking ID: " + bRef + "\n", normalFont));
            refPara.add(new Chunk("Invoice Date: " + invoiceDt.format(DATE_FORMATTER), metaFont));
            rightHeader.addElement(refPara);
            headerTable.addCell(rightHeader);

            headerOuterCell.addElement(headerTable);
            headerWrapper.addCell(headerOuterCell);
            document.add(headerWrapper);

            Paragraph postHeaderGap = new Paragraph(" ");
            postHeaderGap.setLeading(8f);
            document.add(postHeaderGap);

            // 2. Customer, Complete Route & Dispatch Details Section
            document.add(createItinerarySectionBar("Customer & Trip Summary:", sectionSlate, electricBlue,
                    new Font(Font.HELVETICA, 9.5f, Font.BOLD, midnightNavy)));

            PdfPTable infoTable = new PdfPTable(2);
            infoTable.setWidthPercentage(100);
            infoTable.setWidths(new float[]{50, 50});
            infoTable.setSpacingBefore(6f);

            String pickupLoc = buildFullLocationText(booking.getPickupAddress(), booking.getPickupCity(), booking.getPickupPincode());
            String dropAddrTrimmed = booking.getDropAddress() != null ? booking.getDropAddress().trim() : "";
            String dropPinTrimmed = booking.getDropPincode() != null ? booking.getDropPincode().trim() : "";
            String dropLoc = (!dropAddrTrimmed.isEmpty() || !dropPinTrimmed.isEmpty())
                    ? buildFullLocationText(booking.getDropAddress(), booking.getDropCity(), booking.getDropPincode())
                    : cleanCity(booking.getDropCity());

            PdfPCell custCell = new PdfPCell();
            custCell.setBackgroundColor(lightBg);
            custCell.setPadding(8);
            custCell.setBorderColor(borderColor);
            custCell.addElement(new Paragraph("BILLED TO (PASSENGER)", smallLabelFont));
            custCell.addElement(new Paragraph(customerName, normalBoldFont));
            custCell.addElement(new Paragraph("Phone: " + customerPhone, normalFont));
            custCell.addElement(new Paragraph("Pickup: " + pickupLoc, metaFont));
            if (dropLoc != null && !dropLoc.isBlank()) {
                custCell.addElement(new Paragraph("Drop: " + dropLoc, metaFont));
            }
            infoTable.addCell(custCell);

            Integer pkgKm = resolveBookedDistanceKm(booking);
            if (pkgKm == null || pkgKm <= 0) {
                BigDecimal parsedKm = parseInstructionNumber(instructions, "Distance:\\s*([\\d,]+(?:\\.\\d+)?)\\s*km");
                if (parsedKm != null && parsedKm.compareTo(BigDecimal.ZERO) > 0) pkgKm = parsedKm.intValue();
            }
            String routeSummary = buildTripDetailText(booking, pkgKm);
            String pickupSchedule = formatItineraryDateTime(booking.getPickupDateTime());
            String returnDateStr = booking.getReturnDateTime() != null ? formatItineraryDate(booking.getReturnDateTime()) : "";

            PdfPCell tripCell = new PdfPCell();
            tripCell.setBackgroundColor(lightBg);
            tripCell.setPadding(8);
            tripCell.setBorderColor(borderColor);
            tripCell.addElement(new Paragraph("DISPATCHED FLEET & ROUTE", smallLabelFont));
            tripCell.addElement(new Paragraph(resolveAssignedVehicleText(booking), normalBoldFont));
            tripCell.addElement(new Paragraph("Chauffeur: " + resolveAssignedDriverText(booking), normalFont));
            tripCell.addElement(new Paragraph("Route: " + routeSummary, metaFont));
            tripCell.addElement(new Paragraph("Pickup Time: " + pickupSchedule
                    + (!returnDateStr.isEmpty() ? (" • Return: " + returnDateStr) : ""), metaFont));
            infoTable.addCell(tripCell);
            document.add(infoTable);

            Paragraph gapBeforeOdo = new Paragraph(" ");
            gapBeforeOdo.setLeading(7f);
            document.add(gapBeforeOdo);

            // 3. Trip Telemetry & Odometer Audit Strip
            PdfPTable odoBand = new PdfPTable(1);
            odoBand.setWidthPercentage(100);
            PdfPCell odoHeaderCell = new PdfPCell(new Phrase("TRIP TELEMETRY & ODOMETER AUDIT",
                    FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, footerSkyBlue)));
            odoHeaderCell.setBackgroundColor(midnightNavy);
            odoHeaderCell.setBorder(Rectangle.TOP | Rectangle.LEFT | Rectangle.RIGHT);
            odoHeaderCell.setBorderColor(midnightNavy);
            odoHeaderCell.setPadding(5.5f);
            odoBand.addCell(odoHeaderCell);
            document.add(odoBand);

            PdfPTable odoTable = new PdfPTable(4);
            odoTable.setWidthPercentage(100);
            odoTable.setWidths(new float[]{25, 25, 25, 25});
            addTelemetryCell(odoTable, "START READING", (booking.getStartKm() != null ? booking.getStartKm() + " KM" : "—"), borderColor, Color.WHITE);
            addTelemetryCell(odoTable, "END READING", (booking.getEndKm() != null ? booking.getEndKm() + " KM" : "—"), borderColor, Color.WHITE);
            addTelemetryCell(odoTable, "ACTUAL DISTANCE", (booking.getActualKm() != null ? booking.getActualKm() + " KM" : "—"), borderColor, Color.WHITE);
            addTelemetryCell(odoTable, "EXTRA DISTANCE", (booking.getExtraKm() != null && booking.getExtraKm() > 0 ? booking.getExtraKm() + " KM" : "0 KM"), borderColor, Color.WHITE);
            document.add(odoTable);

            Paragraph gapBeforeItems = new Paragraph(" ");
            gapBeforeItems.setLeading(8f);
            document.add(gapBeforeItems);

            // 4. Itemized Tax Invoice Table
            int rentalDays = resolveRentalDays(booking);
            String rentalDurationDisplay = rentalDays + " Day" + (rentalDays > 1 ? "s" : "");

            PdfPTable itemsTable = new PdfPTable(4);
            itemsTable.setWidthPercentage(100);
            itemsTable.setWidths(new float[]{8, 58, 18, 16});

            String[] tableHeaders = {"S.No", "Service Description", "Package / Qty", "Amount (INR)"};
            for (int i = 0; i < tableHeaders.length; i++) {
                PdfPCell hCell = new PdfPCell(new Phrase(tableHeaders[i], tableHeadFont));
                hCell.setBackgroundColor(sectionSlate);
                hCell.setPadding(6);
                hCell.setUseAscender(true);
                hCell.setUseDescender(true);
                hCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
                hCell.setBorderColor(borderColor);
                if (i != 1) hCell.setHorizontalAlignment(Element.ALIGN_CENTER);
                itemsTable.addCell(hCell);
            }

            int sNo = 1;
            addTableRow(itemsTable, String.valueOf(sNo++),
                    "Chauffeur Passenger Rental (" + buildRouteChainText(booking) + ")",
                    rentalDurationDisplay, formatRs(baseRentalFare),
                    normalFont, normalFont, normalFont, normalBoldFont, borderColor);

            for (BookingAddonItem a : addons) {
                addTableRow(itemsTable, String.valueOf(sNo++),
                        a.getName() + (a.getDescription() != null && !a.getDescription().isBlank() ? (" - " + a.getDescription()) : ""),
                        a.getPackageQty() != null ? a.getPackageQty() : "1 Unit",
                        formatRs(a.getPrice() != null ? a.getPrice() : BigDecimal.ZERO),
                        normalFont, normalFont, normalFont, normalBoldFont, borderColor);
            }

            if (extraKmCharge.compareTo(BigDecimal.ZERO) > 0) {
                addTableRow(itemsTable, String.valueOf(sNo++),
                        "Extra Distance Traveled Beyond Package (" + (booking.getExtraKm() != null ? booking.getExtraKm() : 0) + " KM)",
                        (booking.getExtraKm() != null ? booking.getExtraKm() : 0) + " KM", formatRs(extraKmCharge),
                        normalFont, normalFont, normalFont, normalBoldFont, borderColor);
            }
            if (tolls.compareTo(BigDecimal.ZERO) > 0) {
                addTableRow(itemsTable, String.valueOf(sNo++), "Highway Express Tolls & FASTag Receipts", "Actuals", formatRs(tolls),
                        normalFont, normalFont, normalFont, normalBoldFont, borderColor);
            }
            if (permits.compareTo(BigDecimal.ZERO) > 0) {
                addTableRow(itemsTable, String.valueOf(sNo++), "State Border Permit & Entry Taxes", "Actuals", formatRs(permits),
                        normalFont, normalFont, normalFont, normalBoldFont, borderColor);
            }
            if (parking.compareTo(BigDecimal.ZERO) > 0) {
                addTableRow(itemsTable, String.valueOf(sNo++), "Airport & Station Parking Charges", "Actuals", formatRs(parking),
                        normalFont, normalFont, normalFont, normalBoldFont, borderColor);
            }
            if (allowance.compareTo(BigDecimal.ZERO) > 0) {
                addTableRow(itemsTable, String.valueOf(sNo++), "Chauffeur Night / Extra Duty Allowance", "Actuals", formatRs(allowance),
                        normalFont, normalFont, normalFont, normalBoldFont, borderColor);
            }
            if (other.compareTo(BigDecimal.ZERO) > 0) {
                addTableRow(itemsTable, String.valueOf(sNo++),
                        "Other Verified Expenses" + (booking.getOtherChargesNotes() != null ? " (" + booking.getOtherChargesNotes() + ")" : ""),
                        "Actuals", formatRs(other),
                        normalFont, normalFont, normalFont, normalBoldFont, borderColor);
            }
            if (extrasGst.compareTo(BigDecimal.ZERO) > 0) {
                addTableRow(itemsTable, String.valueOf(sNo++), "Applicable GST on Additional Trip Extras (5%)", "5%", formatRs(extrasGst),
                        normalFont, normalFont, normalFont, normalBoldFont, borderColor);
            }

            // Taxable Subtotal + Included GST + Gross Total Rows
            addSummaryTableRow(itemsTable, "Taxable Value (Excl. 5% GST)", formatRs(taxableSubtotal), metaFont, normalFont, Color.WHITE, borderColor);
            addSummaryTableRow(itemsTable, "Total GST (5%)", formatRs(totalGstIncluded), metaFont, normalFont, Color.WHITE, borderColor);
            addSummaryTableRow(itemsTable, "Gross Invoice Total (Inclusive of Taxes)", formatRs(totalFare), tableHeadFont, normalBoldFont, sectionSlate, borderColor);

            document.add(itemsTable);

            Paragraph gapBeforeSettlement = new Paragraph(" ");
            gapBeforeSettlement.setLeading(8f);
            document.add(gapBeforeSettlement);

            // 5. Settlement & Tax Notes
            PdfPTable totalTable = new PdfPTable(2);
            totalTable.setWidthPercentage(100);
            totalTable.setWidths(new float[]{58, 42});

            PdfPCell paymentNotesCell = new PdfPCell();
            paymentNotesCell.setBorder(Rectangle.NO_BORDER);
            paymentNotesCell.addElement(new Paragraph("PAYMENT SETTLEMENT & TAX COMPLIANCE:", smallLabelFont));
            paymentNotesCell.addElement(new Paragraph("• Advance Paid Online: " + formatRs(advancePaid)
                    + " (" + (booking.getPaymentStatus() != null ? booking.getPaymentStatus() : "Advance Paid") + ")", normalFont));
            if (totalFare.compareTo(advancePaid) > 0) {
                paymentNotesCell.addElement(new Paragraph("• Collected by Chauffeur at Drop: " + formatRs(totalFare.subtract(advancePaid))
                        + " (" + (booking.getPaymentMethod() != null && !booking.getPaymentMethod().isBlank() ? booking.getPaymentMethod() : "Cash / UPI") + ")", normalFont));
            }
            paymentNotesCell.addElement(new Paragraph("• Trip completed and fully settled. Outstanding balance: Rs. 0.00",
                    FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.2f, emerald700)));
            paymentNotesCell.addElement(new Paragraph("• Tariff includes vehicle rental, fuel, chauffeur allowance, and 5% GST under SAC 9966.", metaFont));
            totalTable.addCell(paymentNotesCell);

            PdfPCell calcCell = new PdfPCell();
            calcCell.setBackgroundColor(lightBg);
            calcCell.setPadding(8);
            calcCell.setBorderColor(borderColor);
            calcCell.addElement(new Paragraph("Gross Invoice Fare: " + formatRs(totalFare), normalBoldFont));
            calcCell.addElement(new Paragraph("Advance Received: - " + formatRs(advancePaid),
                    FontFactory.getFont(FontFactory.HELVETICA, 8, emerald700)));
            if (totalFare.compareTo(advancePaid) > 0) {
                calcCell.addElement(new Paragraph("Paid at Drop: - " + formatRs(totalFare.subtract(advancePaid)),
                        FontFactory.getFont(FontFactory.HELVETICA, 8, emerald700)));
            }
            Paragraph balLine = new Paragraph("Final Settled Balance: Rs. 0.00", settledFont);
            balLine.setSpacingBefore(3f);
            calcCell.addElement(balLine);
            totalTable.addCell(calcCell);

            document.add(totalTable);

            Paragraph legalNote = new Paragraph(
                    "Computer-generated Tax Invoice. Valid without physical signature under the Information Technology Act.",
                    metaFont
            );
            legalNote.setAlignment(Element.ALIGN_CENTER);
            legalNote.setSpacingBefore(8f);
            legalNote.setSpacingAfter(8f);
            document.add(legalNote);

            // 6. Unified Grab Rentals Midnight Navy Footer
            addBrandedFooter(document, midnightNavy, electricBlue, footerSkyBlue, footerSubtle);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            log.error("Failed to generate Scenario 3 Tax Invoice PDF for booking {}: {}", booking.getBookingReference(), e.getMessage(), e);
            throw new RuntimeException("Error generating booking PDF: " + e.getMessage(), e);
        }
    }

    private void addTelemetryCell(PdfPTable table, String label, String value, Color borderColor, Color bg) {
        PdfPCell cell = new PdfPCell();
        cell.setBackgroundColor(bg);
        cell.setPadding(6);
        cell.setBorderColor(borderColor);
        cell.setHorizontalAlignment(Element.ALIGN_CENTER);
        Paragraph pLabel = new Paragraph(label, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 7, new Color(148, 163, 184)));
        pLabel.setAlignment(Element.ALIGN_CENTER);
        Paragraph pVal = new Paragraph(value, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, Color.BLACK));
        pVal.setAlignment(Element.ALIGN_CENTER);
        cell.addElement(pLabel);
        cell.addElement(pVal);
        table.addCell(cell);
    }

    private void addTableRow(PdfPTable table, String sNo, String desc, String qty, String amount,
                             Font sNoFont, Font descFont, Font qtyFont, Font amountFont, Color borderColor) {
        PdfPCell c0 = new PdfPCell(new Phrase(sNo, sNoFont));
        c0.setHorizontalAlignment(Element.ALIGN_CENTER);
        c0.setVerticalAlignment(Element.ALIGN_MIDDLE);
        c0.setUseAscender(true);
        c0.setUseDescender(true);
        c0.setPadding(6);
        c0.setBorderColor(borderColor);
        table.addCell(c0);

        PdfPCell c1 = new PdfPCell(new Phrase(desc, descFont));
        c1.setVerticalAlignment(Element.ALIGN_MIDDLE);
        c1.setUseAscender(true);
        c1.setUseDescender(true);
        c1.setPadding(6);
        c1.setLeading(2.5f, 1.2f);
        c1.setBorderColor(borderColor);
        table.addCell(c1);

        PdfPCell c2 = new PdfPCell(new Phrase(qty, qtyFont));
        c2.setHorizontalAlignment(Element.ALIGN_CENTER);
        c2.setVerticalAlignment(Element.ALIGN_MIDDLE);
        c2.setUseAscender(true);
        c2.setUseDescender(true);
        c2.setPadding(6);
        c2.setBorderColor(borderColor);
        table.addCell(c2);

        PdfPCell c3 = new PdfPCell(new Phrase(amount, amountFont));
        c3.setHorizontalAlignment(Element.ALIGN_CENTER);
        c3.setVerticalAlignment(Element.ALIGN_MIDDLE);
        c3.setUseAscender(true);
        c3.setUseDescender(true);
        c3.setPadding(6);
        c3.setBorderColor(borderColor);
        table.addCell(c3);
    }

    private byte[] generateTravelItineraryPdf(Booking booking, int scenario) {
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document document = new Document(PageSize.A4, 34, 34, 24, 24);
            PdfWriter.getInstance(document, baos);
            document.open();

            Color whiteBg = Color.WHITE;
            Color midnightNavy = new Color(15, 23, 42);       // #0F172A
            Color electricBlue = new Color(0, 130, 254);      // #0082FE
            Color footerSkyBlue = new Color(56, 189, 248);    // #38BDF8
            Color sectionSlate = new Color(241, 245, 249);    // #F1F5F9
            Color textDark = new Color(33, 37, 41);
            Color textMuted = new Color(75, 85, 99);
            Color footerSubtle = new Color(226, 232, 240);    // #E2E8F0

            Font titleFont = new Font(Font.HELVETICA, 17, Font.BOLD, midnightNavy);
            Font brandFallbackFont = new Font(Font.HELVETICA, 18, Font.BOLD, midnightNavy);
            Font sectionFont = new Font(Font.HELVETICA, 9.5f, Font.BOLD, midnightNavy);
            Font labelFont = new Font(Font.HELVETICA, 9f, Font.BOLD, midnightNavy);
            Font valueFont = new Font(Font.HELVETICA, 9f, Font.NORMAL, textDark);
            Font valueBoldFont = new Font(Font.HELVETICA, 9f, Font.BOLD, midnightNavy);
            Font smallFont = new Font(Font.HELVETICA, 8.2f, Font.NORMAL, textDark);
            Font smallMutedFont = new Font(Font.HELVETICA, 8f, Font.NORMAL, textMuted);
            Font footerLabelFont = new Font(Font.HELVETICA, 7.5f, Font.NORMAL, footerSubtle);
            Font footerBoldFont = new Font(Font.HELVETICA, 8.2f, Font.BOLD, footerSkyBlue);
            Font linkFont = new Font(Font.HELVETICA, 8.5f, Font.UNDERLINE, electricBlue);

            // 1. Crisp White Brand Header framed with Midnight Navy & Electric Blue
            PdfPTable topBanner = new PdfPTable(1);
            topBanner.setWidthPercentage(100);
            PdfPCell bannerCell = new PdfPCell();
            bannerCell.setBackgroundColor(whiteBg);
            bannerCell.setBorder(Rectangle.TOP | Rectangle.BOTTOM);
            bannerCell.setBorderWidthTop(4f);
            bannerCell.setBorderColorTop(midnightNavy);
            bannerCell.setBorderWidthBottom(1.8f);
            bannerCell.setBorderColorBottom(electricBlue);
            bannerCell.setPaddingTop(12f);
            bannerCell.setPaddingBottom(12f);
            bannerCell.setHorizontalAlignment(Element.ALIGN_CENTER);

            Image logo = loadBrandLogo();
            if (logo != null) {
                logo.scaleToFit(115f, 38f);
                logo.setAlignment(Element.ALIGN_CENTER);
                bannerCell.addElement(logo);
            } else {
                Paragraph brandTitle = new Paragraph("GRAB RENTALS", brandFallbackFont);
                brandTitle.setAlignment(Element.ALIGN_CENTER);
                bannerCell.addElement(brandTitle);
            }

            String docHeading = "Travel Itinerary";
            Paragraph itineraryTitle = new Paragraph(docHeading, titleFont);
            itineraryTitle.setAlignment(Element.ALIGN_CENTER);
            itineraryTitle.setSpacingBefore(4f);
            itineraryTitle.setSpacingAfter(4f);
            bannerCell.addElement(itineraryTitle);

            PdfPTable accentBar = new PdfPTable(1);
            accentBar.setWidthPercentage(10f);
            PdfPCell accentCell = new PdfPCell();
            accentCell.setFixedHeight(2.2f);
            accentCell.setBackgroundColor(electricBlue);
            accentCell.setBorder(Rectangle.NO_BORDER);
            accentBar.addCell(accentCell);
            bannerCell.addElement(accentBar);

            topBanner.addCell(bannerCell);
            document.add(topBanner);

            Paragraph spacerAfterHeader = new Paragraph(" ");
            spacerAfterHeader.setLeading(10f);
            document.add(spacerAfterHeader);

            // Parse booking & pricing breakdown details
            String instructions = booking.getSpecialInstructions() != null ? booking.getSpecialInstructions() : "";
            Integer kmLimit = resolveBookedDistanceKm(booking);
            if (kmLimit == null || kmLimit <= 0) {
                BigDecimal parsedKm = parseInstructionNumber(instructions, "Distance:\\s*([\\d,]+(?:\\.\\d+)?)\\s*km");
                if (parsedKm != null && parsedKm.compareTo(BigDecimal.ZERO) > 0) {
                    kmLimit = parsedKm.intValue();
                }
            }

            BigDecimal perKmRate = parseInstructionNumber(instructions, "Rate:\\s*(?:Rs\\.?|₹)?\\s*([\\d,]+(?:\\.\\d+)?)/km");
            BigDecimal extraKmRate = resolveExtraKmRate(booking);
            BigDecimal parsedBaseFare = parseInstructionNumber(instructions, "BaseFare:\\s*(?:Rs\\.?|₹)?\\s*([\\d,]+(?:\\.\\d+)?)");
            boolean isAirportItinerary = booking.getTripType() != null && booking.getTripType().toUpperCase().contains("AIRPORT");
            BigDecimal parsedDriverAllowance = isAirportItinerary
                    ? BigDecimal.ZERO
                    : parseInstructionNumber(instructions, "DriverAllowance:\\s*(?:Rs\\.?|₹)?\\s*([\\d,]+(?:\\.\\d+)?)");
            BigDecimal parsedTaxes = parseInstructionNumber(instructions, "Taxes:\\s*(?:Rs\\.?|₹)?\\s*([\\d,]+(?:\\.\\d+)?)");

            List<BookingAddonItem> addons = BookingResponse.extractAddons(booking);
            BigDecimal addonsTotal = BigDecimal.ZERO;
            for (BookingAddonItem a : addons) {
                if (a.getPrice() != null) {
                    addonsTotal = addonsTotal.add(a.getPrice());
                }
            }

            BigDecimal totalFare = booking.getTotalFare() != null ? booking.getTotalFare() : BigDecimal.ZERO;
            BigDecimal gstAmount;
            if (parsedTaxes != null && parsedTaxes.compareTo(BigDecimal.ZERO) > 0) {
                gstAmount = parsedTaxes.setScale(0, RoundingMode.HALF_UP);
            } else {
                gstAmount = totalFare.multiply(new BigDecimal("5"))
                        .divide(new BigDecimal("105"), 0, RoundingMode.HALF_UP);
            }

            boolean driverAllowanceInAddons = addons.stream()
                    .anyMatch(a -> "driver_allowance".equals(a.getId()));
            BigDecimal baseAndBataAmount = totalFare.subtract(addonsTotal).subtract(gstAmount);
            if (baseAndBataAmount.compareTo(BigDecimal.ZERO) < 0) {
                baseAndBataAmount = BigDecimal.ZERO;
            }
            if (parsedBaseFare != null && parsedBaseFare.compareTo(BigDecimal.ZERO) > 0) {
                if (driverAllowanceInAddons) {
                    if (parsedBaseFare.subtract(baseAndBataAmount).abs().compareTo(new BigDecimal("5")) <= 0) {
                        baseAndBataAmount = parsedBaseFare;
                    }
                } else {
                    BigDecimal bata = parsedDriverAllowance != null ? parsedDriverAllowance : BigDecimal.ZERO;
                    BigDecimal parsedCombined = parsedBaseFare.add(bata);
                    if (parsedCombined.subtract(baseAndBataAmount).abs().compareTo(new BigDecimal("5")) <= 0) {
                        baseAndBataAmount = parsedCombined;
                    }
                }
            }

            int rentalDays = Math.max(1, resolveRentalDays(booking));
            BigDecimal bataTotal = !driverAllowanceInAddons && parsedDriverAllowance != null && parsedDriverAllowance.compareTo(BigDecimal.ZERO) > 0
                    ? parsedDriverAllowance
                    : BigDecimal.ZERO;

            // 2. Booking Details Section
            document.add(createItinerarySectionBar("Booking Details:", sectionSlate, electricBlue, sectionFont));

            PdfPTable bookingTable = new PdfPTable(new float[]{36f, 64f});
            bookingTable.setWidthPercentage(100);
            bookingTable.setSpacingBefore(6f);
            bookingTable.setSpacingAfter(8f);

            String bRef = booking.getBookingReference() != null ? booking.getBookingReference()
                    : (booking.getId() != null ? "GR-" + booking.getId() : "N/A");
            addItineraryRow(bookingTable, "Booking ID:", bRef, labelFont, valueFont);

            String pickupLoc = buildFullLocationText(booking.getPickupAddress(), booking.getPickupCity(), booking.getPickupPincode());
            addItineraryRow(bookingTable, "Pickup Location:", pickupLoc, labelFont, valueFont);

            String dropAddrTrimmed = booking.getDropAddress() != null ? booking.getDropAddress().trim() : "";
            String dropCityTrimmed = booking.getDropCity() != null ? booking.getDropCity().trim() : "";
            String dropPinTrimmed = booking.getDropPincode() != null ? booking.getDropPincode().trim() : "";
            String tripTypeRawCheck = booking.getTripType() != null ? booking.getTripType().toUpperCase() : "OUTSTATION";
            boolean isLocalTrip = tripTypeRawCheck.contains("LOCAL") || tripTypeRawCheck.contains("HOURLY");
            if (!isLocalTrip && (!dropAddrTrimmed.isEmpty() || !dropCityTrimmed.isEmpty() || !dropPinTrimmed.isEmpty())) {
                String dropLoc = buildFullLocationText(booking.getDropAddress(), booking.getDropCity(), booking.getDropPincode());
                addItineraryRow(bookingTable, "Drop Location:", dropLoc, labelFont, valueFont);
            }

            String pickupTimeStr = formatItineraryDateTime(booking.getPickupDateTime());
            addItineraryRow(bookingTable, "Pickup Time:", pickupTimeStr, labelFont, valueFont);

            String tripTypeRaw = booking.getTripType() != null ? booking.getTripType().toUpperCase() : "OUTSTATION";
            boolean isRoundTrip = tripTypeRaw.contains("ROUND");
            if (isRoundTrip || booking.getReturnDateTime() != null) {
                LocalDateTime returnDt = booking.getReturnDateTime();
                if (returnDt == null && booking.getPickupDateTime() != null && rentalDays > 1) {
                    returnDt = booking.getPickupDateTime().plusDays(rentalDays - 1L);
                }
                if (returnDt != null) {
                    addItineraryRow(bookingTable, "Return Date:", formatItineraryDate(returnDt), labelFont, valueFont);
                }
            }

            String tripDetail = buildTripDetailText(booking, kmLimit);
            addItineraryRow(bookingTable, "Trip Detail:", tripDetail, labelFont, valueFont);
            addItineraryRow(bookingTable, "Car Type:", resolveVehicleDisplayName(booking), labelFont, valueFont);

            if (scenario == 2) {
                String vehicleInfo = resolveAssignedVehicleText(booking);
                String driverInfo = resolveAssignedDriverText(booking);
                addItineraryRow(bookingTable, "Assigned Vehicle:", vehicleInfo, labelFont, valueFont);
                addItineraryRow(bookingTable, "Chauffeur Details:", driverInfo, labelFont, valueFont);
            }

            document.add(bookingTable);

            // 3. Billing Details Section
            document.add(createItinerarySectionBar("Billing Details:", sectionSlate, electricBlue, sectionFont));

            PdfPTable billingTable = new PdfPTable(new float[]{36f, 64f});
            billingTable.setWidthPercentage(100);
            billingTable.setSpacingBefore(6f);
            billingTable.setSpacingAfter(6f);

            addItineraryRow(
                    billingTable,
                    "Total Amount:",
                    formatRs(totalFare) + " (Inclusive of taxes)",
                    labelFont,
                    valueBoldFont
            );

            String baseFareFormula = buildBaseFareFormula(kmLimit, perKmRate, rentalDays, bataTotal, baseAndBataAmount);
            addItineraryRow(billingTable, "a) Base Fare", baseFareFormula, valueFont, valueFont);

            boolean hasAddons = !addons.isEmpty();
            if (hasAddons) {
                addItineraryRow(billingTable, "b) Special Services", "", valueFont, valueFont);
                for (BookingAddonItem addon : addons) {
                    String addonPrice = addon.getPrice() != null ? formatRs(addon.getPrice()) : "Included";
                    addIndentedItineraryRow(billingTable, addon.getName(), addonPrice, valueFont);
                }
            }

            String gstLabel = hasAddons ? "c) GST (5%)" : "b) GST (5%)";
            addItineraryRow(billingTable, gstLabel, formatRs(gstAmount), valueFont, valueFont);

            String paymentInstruction = buildItineraryPaymentInstruction(booking, totalFare);
            addItineraryRow(billingTable, "Payment Method:", paymentInstruction, labelFont, valueFont);

            document.add(billingTable);

            // Extra Charges sub-section
            Paragraph extraHeading = new Paragraph(
                    "Extra Charges, if applicable (to be paid to the driver during the trip):",
                    labelFont
            );
            extraHeading.setIndentationLeft(14f);
            extraHeading.setSpacingBefore(2f);
            extraHeading.setSpacingAfter(4f);
            document.add(extraHeading);

            List<String> extraChargeNotes = new ArrayList<>();
            if (tripTypeRaw.contains("LOCAL") || tripTypeRaw.contains("HOURLY")) {
                extraChargeNotes.add("a) Usage beyond booked package hours/km limit will be charged at "
                        + formatRs(extraKmRate) + "/km plus applicable extra hour charges.");
            } else if (tripTypeRaw.contains("AIRPORT")) {
                extraChargeNotes.add("a) Fixed airport transfer route; additional detours beyond pickup/drop will be charged at "
                        + formatRs(extraKmRate) + "/km.");
            } else if (kmLimit != null && kmLimit > 0) {
                extraChargeNotes.add("a) Distance travelled beyond " + kmLimit + " km will be charged at "
                        + formatRs(extraKmRate) + "/km.");
            } else {
                extraChargeNotes.add("a) Distance travelled beyond package limit will be charged at "
                        + formatRs(extraKmRate) + "/km.");
            }
            extraChargeNotes.add("b) This fare does not include inter-state tax, toll and parking. Please pay directly to the authorities and collect the receipt.");

            BigDecimal nightRate = BigDecimal.ZERO;
            if (bataTotal.compareTo(BigDecimal.ZERO) > 0) {
                nightRate = bataTotal.divide(new BigDecimal(rentalDays), 0, RoundingMode.HALF_UP);
            }
            if (nightRate.compareTo(BigDecimal.ZERO) <= 0) {
                nightRate = new BigDecimal("300");
            }
            extraChargeNotes.add("c) For night driving between 09:45 PM to 6:00 AM, a night driving allowance of "
                    + formatRs(nightRate) + " (per night) will need to be paid to the driver.");

            for (String note : extraChargeNotes) {
                Paragraph p = new Paragraph(note, smallFont);
                p.setIndentationLeft(26f);
                p.setSpacingAfter(3.5f);
                p.setLeading(11.5f);
                document.add(p);
            }

            Paragraph preTncSpace = new Paragraph(" ");
            preTncSpace.setLeading(6f);
            document.add(preTncSpace);

            // 4. Important T&C Section
            document.add(createItinerarySectionBar("Important T&C:", sectionSlate, electricBlue, sectionFont));

            String[] tncItems = new String[]{
                    "Your Trip has a KM limit (and Hours limit in case of local rental packages). If your usage exceeds these limits, you will be charged for the excess KM/hours used.",
                    "The Airport entry/parking charge, if applicable, is not included in the fare unless pre-selected and will be charged extra as per actuals.",
                    "Selected special services include 5% GST. In case we are unable to fulfill a requested add-on attribute, the charge for that item will be waived.",
                    "All road toll fees, parking charges, state permit taxes etc. are charged extra and need to be paid directly to the concerned authorities as per actuals.",
                    "For driving between 09:45 PM to 06:00 AM on any night, an additional night driving allowance will be applicable and payable to the driver.",
                    "Please ensure you have covered all cities you plan to visit in your itinerary. Adding a new city during the trip may incur additional charges.",
                    "If your trip involves steep hill climbs, cab AC may need to be switched off temporarily during such climbs.",
                    "If you have a preference for a route, you can suggest it to the driver, though the driver will use the safest and best suited route.",
                    "The driver would require periodic tea-breaks and meal-breaks during long journeys, which can be coordinated directly with him.",
                    "At the end of the trip, please check your belongings carefully before exiting the vehicle.",
                    "Any discrepancies regarding the bill amount will be considered within 24 hours of invoice generation."
            };

            Paragraph tncGap = new Paragraph();
            tncGap.setLeading(4f);
            document.add(tncGap);

            for (String item : tncItems) {
                Paragraph p = new Paragraph("\u2022  " + item, smallMutedFont);
                p.setIndentationLeft(14f);
                p.setFirstLineIndent(-8f);
                p.setSpacingAfter(2.2f);
                p.setLeading(10.5f);
                document.add(p);
            }

            PdfPTable detailsTncTable = new PdfPTable(new float[]{36f, 64f});
            detailsTncTable.setWidthPercentage(100);
            detailsTncTable.setSpacingBefore(4f);
            detailsTncTable.setSpacingAfter(10f);

            PdfPCell tncLeft = new PdfPCell(new Phrase("Details T&C:", labelFont));
            tncLeft.setBorder(Rectangle.NO_BORDER);
            tncLeft.setPaddingLeft(28f);
            tncLeft.setPaddingTop(2f);
            tncLeft.setPaddingBottom(2f);
            detailsTncTable.addCell(tncLeft);

            Chunk linkChunk = new Chunk("click here", linkFont);
            linkChunk.setAnchor("https://grabrentals.in/terms");
            PdfPCell tncRight = new PdfPCell(new Phrase(linkChunk));
            tncRight.setBorder(Rectangle.NO_BORDER);
            tncRight.setPaddingTop(2f);
            tncRight.setPaddingBottom(2f);
            detailsTncTable.addCell(tncRight);
            document.add(detailsTncTable);

            // 5. Bottom Midnight Navy Brand Footer
            addBrandedFooter(document, midnightNavy, electricBlue, footerSkyBlue, footerSubtle);

            document.close();
            return baos.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("Failed to generate Travel Itinerary PDF for booking " + booking.getId(), e);
        }
    }

    private Image loadBrandLogo() {
        try (InputStream logoStream = InvoicePdfGeneratorService.class.getResourceAsStream("/images/brand-logo.png")) {
            if (logoStream != null) {
                return Image.getInstance(logoStream.readAllBytes());
            }
        } catch (Exception e) {
            log.debug("Could not embed brand logo in PDF: {}", e.getMessage());
        }
        return null;
    }

    private void addBrandedFooter(Document document, Color midnightNavy, Color electricBlue, Color footerSkyBlue, Color footerSubtle) throws DocumentException {
        Font footerLabelFont = new Font(Font.HELVETICA, 7.5f, Font.NORMAL, footerSubtle);
        Font footerBoldFont = new Font(Font.HELVETICA, 8.2f, Font.BOLD, footerSkyBlue);

        PdfPTable bottomBanner = new PdfPTable(new float[]{30f, 42f, 28f});
        bottomBanner.setWidthPercentage(100);

        PdfPCell leftFooter = new PdfPCell();
        leftFooter.setBackgroundColor(midnightNavy);
        leftFooter.setBorder(Rectangle.TOP);
        leftFooter.setBorderWidthTop(2f);
        leftFooter.setBorderColorTop(electricBlue);
        leftFooter.setPadding(11f);
        leftFooter.setVerticalAlignment(Element.ALIGN_MIDDLE);
        Paragraph queryP = new Paragraph();
        queryP.setLeading(10.5f);
        queryP.add(new Phrase("In case of any queries\nreach out to us at:\n", footerLabelFont));
        queryP.add(new Phrase("grabrentals2016@gmail.com", footerBoldFont));
        leftFooter.addElement(queryP);

        PdfPCell centerFooter = new PdfPCell();
        centerFooter.setBackgroundColor(midnightNavy);
        centerFooter.setBorder(Rectangle.TOP);
        centerFooter.setBorderWidthTop(2f);
        centerFooter.setBorderColorTop(electricBlue);
        centerFooter.setPadding(11f);
        centerFooter.setHorizontalAlignment(Element.ALIGN_CENTER);
        centerFooter.setVerticalAlignment(Element.ALIGN_MIDDLE);
        Paragraph pillarsP = new Paragraph(
                "Transparent Billing  |  24x7 Support  |  Courteous Chauffeur",
                new Font(Font.HELVETICA, 7.2f, Font.BOLD, footerSubtle)
        );
        pillarsP.setAlignment(Element.ALIGN_CENTER);
        centerFooter.addElement(pillarsP);

        PdfPCell rightFooter = new PdfPCell();
        rightFooter.setBackgroundColor(midnightNavy);
        rightFooter.setBorder(Rectangle.TOP);
        rightFooter.setBorderWidthTop(2f);
        rightFooter.setBorderColorTop(electricBlue);
        rightFooter.setPadding(11f);
        rightFooter.setHorizontalAlignment(Element.ALIGN_RIGHT);
        rightFooter.setVerticalAlignment(Element.ALIGN_MIDDLE);
        Paragraph contactP = new Paragraph();
        contactP.setAlignment(Element.ALIGN_RIGHT);
        contactP.setLeading(11f);
        contactP.add(new Phrase("www.grabrentals.in\n", footerBoldFont));
        contactP.add(new Phrase("+91 9071 100 200", new Font(Font.HELVETICA, 8.2f, Font.BOLD, Color.WHITE)));
        rightFooter.addElement(contactP);

        bottomBanner.addCell(leftFooter);
        bottomBanner.addCell(centerFooter);
        bottomBanner.addCell(rightFooter);
        document.add(bottomBanner);
    }

    private void addSummaryTableRow(PdfPTable table, String label, String value, Font labelFont, Font valueFont, Color bg, Color borderColor) {
        PdfPCell labelCell = new PdfPCell(new Phrase(label, labelFont));
        labelCell.setColspan(3);
        labelCell.setHorizontalAlignment(Element.ALIGN_RIGHT);
        labelCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        labelCell.setUseAscender(true);
        labelCell.setUseDescender(true);
        labelCell.setPadding(5.5f);
        labelCell.setBackgroundColor(bg);
        labelCell.setBorderColor(borderColor);
        table.addCell(labelCell);

        PdfPCell valCell = new PdfPCell(new Phrase(value, valueFont));
        valCell.setHorizontalAlignment(Element.ALIGN_CENTER);
        valCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        valCell.setUseAscender(true);
        valCell.setUseDescender(true);
        valCell.setPadding(5.5f);
        valCell.setBackgroundColor(bg);
        valCell.setBorderColor(borderColor);
        table.addCell(valCell);
    }

    private PdfPTable createItinerarySectionBar(String title, Color bg, Color accentBorder, Font font) {
        PdfPTable bar = new PdfPTable(1);
        bar.setWidthPercentage(100);
        PdfPCell cell = new PdfPCell(new Phrase(title, font));
        cell.setBackgroundColor(bg);
        cell.setBorder(Rectangle.LEFT);
        cell.setBorderWidthLeft(3f);
        cell.setBorderColorLeft(accentBorder);
        cell.setPaddingTop(5.5f);
        cell.setPaddingBottom(5.5f);
        cell.setPaddingLeft(8f);
        cell.setPaddingRight(8f);
        bar.addCell(cell);
        return bar;
    }

    private void addItineraryRow(PdfPTable table, String label, String value, Font labelFont, Font valueFont) {
        PdfPCell left = new PdfPCell(new Phrase(label != null ? label : "", labelFont));
        left.setBorder(Rectangle.NO_BORDER);
        left.setPaddingLeft(28f);
        left.setPaddingRight(8f);
        left.setPaddingTop(3f);
        left.setPaddingBottom(3f);

        PdfPCell right = new PdfPCell(new Phrase(value != null ? value : "", valueFont));
        right.setBorder(Rectangle.NO_BORDER);
        right.setPaddingLeft(4f);
        right.setPaddingRight(8f);
        right.setPaddingTop(3f);
        right.setPaddingBottom(3f);

        table.addCell(left);
        table.addCell(right);
    }

    private void addIndentedItineraryRow(PdfPTable table, String label, String value, Font valueFont) {
        PdfPCell left = new PdfPCell(new Phrase(label != null ? label : "", valueFont));
        left.setBorder(Rectangle.NO_BORDER);
        left.setPaddingLeft(42f);
        left.setPaddingRight(8f);
        left.setPaddingTop(2.5f);
        left.setPaddingBottom(2.5f);

        PdfPCell right = new PdfPCell(new Phrase(value != null ? value : "", valueFont));
        right.setBorder(Rectangle.NO_BORDER);
        right.setPaddingLeft(4f);
        right.setPaddingRight(8f);
        right.setPaddingTop(2.5f);
        right.setPaddingBottom(2.5f);

        table.addCell(left);
        table.addCell(right);
    }

    private String formatRs(BigDecimal amount) {
        if (amount == null) {
            return "Rs. 0";
        }
        NumberFormat nf = NumberFormat.getNumberInstance(new Locale("en", "IN"));
        BigDecimal normalized = amount.stripTrailingZeros();
        if (normalized.scale() <= 0) {
            nf.setMaximumFractionDigits(0);
            nf.setMinimumFractionDigits(0);
            return "Rs. " + nf.format(amount.setScale(0, RoundingMode.HALF_UP));
        }
        nf.setMinimumFractionDigits(2);
        nf.setMaximumFractionDigits(2);
        return "Rs. " + nf.format(amount.setScale(2, RoundingMode.HALF_UP));
    }

    private BigDecimal parseInstructionNumber(String instructions, String regex) {
        if (instructions == null || instructions.isBlank()) {
            return null;
        }
        Matcher m = Pattern.compile(regex, Pattern.CASE_INSENSITIVE).matcher(instructions);
        if (m.find()) {
            try {
                return new BigDecimal(m.group(1).replace(",", "").trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private String formatItineraryDateTime(LocalDateTime dt) {
        if (dt == null) {
            return "Scheduled Pickup";
        }
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("h:mm a, d MMM yyyy", Locale.ENGLISH);
        return dt.format(fmt).replace("AM", "am").replace("PM", "pm");
    }

    private String formatItineraryDate(LocalDateTime dt) {
        if (dt == null) {
            return "";
        }
        return dt.format(DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH));
    }

    private String buildFullLocationText(String fullAddress, String cityField, String pincode) {
        String addr = fullAddress != null ? fullAddress.trim().replaceAll("\\s{2,}", " ") : "";
        String city = cityField != null ? cityField.trim().replaceAll("\\s{2,}", " ") : "";

        String base;
        if (addr.isEmpty()) {
            base = !city.isEmpty() ? city : "India";
        } else if (city.isEmpty()) {
            base = addr;
        } else {
            String addrCore = addr.replaceAll("(?i),?\\s*India\\s*$", "")
                    .replaceAll("\\b\\d{6}\\b", "")
                    .replaceAll(",\\s*,", ",")
                    .trim();
            String cityCore = city.replaceAll("(?i),?\\s*India\\s*$", "")
                    .replaceAll("\\b\\d{6}\\b", "")
                    .replaceAll(",\\s*,", ",")
                    .trim();
            String addrFirst = addrCore.split(",")[0].trim().toLowerCase();
            String cityLower = cityCore.toLowerCase();
            String addrLower = addrCore.toLowerCase();

            if (cityLower.contains(addrLower) && city.length() >= addr.length()) {
                base = city;
            } else if (addrLower.contains(cityLower)) {
                base = addr;
            } else if (!addrFirst.isEmpty() && cityLower.contains(addrFirst) && city.length() > addr.length()) {
                base = city;
            } else {
                String shortCity = cleanCity(city);
                if (!shortCity.isEmpty() && addrLower.contains(shortCity.toLowerCase())) {
                    base = addr;
                } else {
                    base = addr + ", " + city;
                }
            }
        }

        String pin = pincode != null ? pincode.trim() : "";
        if (!pin.isEmpty() && !base.contains(pin)) {
            return base + " (Pin: " + pin + ")";
        }
        return base;
    }

    private List<String> parseItineraryStops(String stopsRaw) {
        List<String> result = new ArrayList<>();
        if (stopsRaw == null || stopsRaw.isBlank()) {
            return result;
        }
        String trimmed = stopsRaw.trim();
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
            trimmed = trimmed.substring(1, trimmed.length() - 1);
        }
        String[] parts = trimmed.split("\\s*(?:\\||->|—)\\s*");
        if (parts.length == 1 && trimmed.contains(",") && !trimmed.matches(".*\\b(India|Tamil Nadu|Karnataka|Kerala|Maharashtra|Telangana|Andhra Pradesh)\\b.*")) {
            parts = trimmed.split("\\s*,\\s*");
        }
        for (String part : parts) {
            String cleaned = part.replace("\"", "").replace("'", "").trim();
            String city = cleanCity(cleaned);
            if (!city.isEmpty()) {
                result.add(city);
            } else if (!cleaned.isEmpty()) {
                result.add(cleaned);
            }
        }
        return result;
    }

    private String buildRouteChainText(Booking booking) {
        String pickup = cleanCity(booking.getPickupCity());
        if (pickup.isEmpty()) pickup = cleanCity(booking.getPickupAddress());
        String drop = cleanCity(booking.getDropCity());
        if (drop.isEmpty()) drop = cleanCity(booking.getDropAddress());
        if (pickup.isEmpty()) pickup = "Pickup";
        if (drop.isEmpty()) drop = "Destination";

        String tripRaw = booking.getTripType() != null ? booking.getTripType().toUpperCase() : "OUTSTATION";
        List<String> routePoints = new ArrayList<>();
        routePoints.add(pickup);
        for (String stop : parseItineraryStops(booking.getStops())) {
            if (!stop.equalsIgnoreCase(routePoints.get(routePoints.size() - 1))) {
                routePoints.add(stop);
            }
        }
        if (!drop.equalsIgnoreCase(routePoints.get(routePoints.size() - 1))) {
            routePoints.add(drop);
        }
        if (tripRaw.contains("ROUND") && routePoints.size() >= 2
                && !routePoints.get(routePoints.size() - 1).equalsIgnoreCase(pickup)) {
            routePoints.add(pickup);
        }

        return String.join(" - ", routePoints);
    }

    private String buildTripDetailText(Booking booking, Integer kmLimit) {
        String tripRaw = booking.getTripType() != null ? booking.getTripType().toUpperCase() : "OUTSTATION";
        String tripLabel;
        if (tripRaw.contains("ROUND")) {
            tripLabel = "Round Trip";
        } else if (tripRaw.contains("LOCAL") || tripRaw.contains("HOURLY")) {
            tripLabel = "Local Rental";
        } else if (tripRaw.contains("AIRPORT")) {
            tripLabel = "Airport Transfer";
        } else {
            tripLabel = "One Way";
        }

        String routeChain = buildRouteChainText(booking);
        if (kmLimit != null && kmLimit > 0) {
            return routeChain + " (" + kmLimit + " km " + tripLabel + ")";
        }
        return routeChain + " (" + tripLabel + ")";
    }

    private String resolveAssignedVehicleText(Booking booking) {
        if (booking.getAssignedVehicle() != null) {
            String model = booking.getAssignedVehicle().getModel() != null ? booking.getAssignedVehicle().getModel().trim() : "";
            String plate = booking.getAssignedVehicle().getRegistrationNumber() != null
                    ? booking.getAssignedVehicle().getRegistrationNumber().trim()
                    : (booking.getAssignedVehicle().getVehicleNumber() != null
                    ? booking.getAssignedVehicle().getVehicleNumber().trim() : "");
            if (!model.isEmpty() && !plate.isEmpty()) return model + " (" + plate + ")";
            if (!model.isEmpty()) return model;
            if (!plate.isEmpty()) return plate;
        }
        String manualModel = booking.getManualVehicleModel() != null ? booking.getManualVehicleModel().trim() : "";
        String manualNo = booking.getManualVehicleNumber() != null ? booking.getManualVehicleNumber().trim() : "";
        if (!manualModel.isEmpty() && !manualNo.isEmpty()) return manualModel + " (" + manualNo + ")";
        if (!manualModel.isEmpty()) return manualModel;
        if (!manualNo.isEmpty()) return manualNo;
        return "Will be shared prior to pickup";
    }

    private String resolveAssignedDriverText(Booking booking) {
        String name = booking.getAssignedDriver() != null && booking.getAssignedDriver().getName() != null
                ? booking.getAssignedDriver().getName().trim()
                : (booking.getManualDriverName() != null ? booking.getManualDriverName().trim() : "");
        String phone = booking.getAssignedDriver() != null && booking.getAssignedDriver().getPhone() != null
                ? booking.getAssignedDriver().getPhone().trim()
                : (booking.getManualDriverPhone() != null ? booking.getManualDriverPhone().trim() : "");
        if (!name.isEmpty() && !phone.isEmpty()) return name + " \u2022 " + phone;
        if (!name.isEmpty()) return name;
        if (!phone.isEmpty()) return phone;
        return "Will be shared 2 hrs prior to pickup";
    }

    private String buildBaseFareFormula(Integer kmLimit, BigDecimal perKmRate, int rentalDays,
                                        BigDecimal bataTotal, BigDecimal baseAndBataAmount) {
        if (kmLimit != null && kmLimit > 0 && perKmRate != null && perKmRate.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal distComponent = perKmRate.multiply(new BigDecimal(kmLimit));
            BigDecimal combinedCheck = distComponent.add(bataTotal);
            if (combinedCheck.subtract(baseAndBataAmount).abs().compareTo(new BigDecimal("10")) <= 0) {
                StringBuilder sb = new StringBuilder();
                sb.append(kmLimit).append(" km X ").append(formatRs(perKmRate));
                if (bataTotal.compareTo(BigDecimal.ZERO) > 0) {
                    BigDecimal perDayBata = bataTotal.divide(new BigDecimal(rentalDays), 0, RoundingMode.HALF_UP);
                    sb.append(" + ").append(rentalDays)
                            .append(rentalDays == 1 ? " Day" : " Days")
                            .append(" X ").append(formatRs(perDayBata));
                }
                sb.append(" = ").append(formatRs(baseAndBataAmount));
                return sb.toString();
            }
        }
        return formatRs(baseAndBataAmount);
    }

    private String buildItineraryPaymentInstruction(Booking booking, BigDecimal totalFare) {
        BigDecimal adv = booking.getAdvancePaid() != null ? booking.getAdvancePaid() : BigDecimal.ZERO;
        BigDecimal due = booking.getDueAmount() != null ? booking.getDueAmount() : totalFare.subtract(adv);
        if (due.compareTo(BigDecimal.ZERO) < 0) due = BigDecimal.ZERO;
        String status = booking.getPaymentStatus() != null ? booking.getPaymentStatus().toUpperCase() : "";
        String method = booking.getPaymentMethod() != null && !booking.getPaymentMethod().isBlank()
                ? booking.getPaymentMethod().trim() : "Online / Cash";

        if ("PAID".equals(status) || (adv.compareTo(BigDecimal.ZERO) > 0 && due.compareTo(BigDecimal.ZERO) == 0)) {
            return "Paid in full (" + formatRs(totalFare) + " via " + method + "); any extras payable directly during the trip";
        }
        if (adv.compareTo(BigDecimal.ZERO) > 0 && due.compareTo(BigDecimal.ZERO) > 0) {
            return "Advance Paid: " + formatRs(adv) + " (" + method + "). Pay balance " + formatRs(due) + " to driver during the trip with extras (if applicable)";
        }
        return "Pay " + formatRs(totalFare) + " to driver during the trip with extras (if applicable)";
    }

    private String formatCurrency(BigDecimal amount) {
        if (amount == null) return "0.00";
        return amount.setScale(2, RoundingMode.HALF_UP).toString();
    }

    private String resolveCustomerName(Booking booking) {
        if (booking.getPassengerName() != null && !booking.getPassengerName().isBlank()) {
            return booking.getPassengerName();
        }
        if (booking.getCustomer() != null && booking.getCustomer().getName() != null && !booking.getCustomer().getName().isBlank()) {
            return booking.getCustomer().getName();
        }
        return "Valued Passenger";
    }

    private String resolveCustomerPhone(Booking booking) {
        if (booking.getPassengerPhone() != null && !booking.getPassengerPhone().isBlank()) {
            return booking.getPassengerPhone();
        }
        if (booking.getCustomer() != null && booking.getCustomer().getPhone() != null && !booking.getCustomer().getPhone().isBlank()) {
            return booking.getCustomer().getPhone();
        }
        return "+91 Contact on File";
    }

    private static final Pattern INDIAN_STATE_PATTERN = Pattern.compile(
            "^(?:Tamil\\s*Nadu|Karnataka|Kerala|Andhra\\s*Pradesh|Telangana|Maharashtra|Gujarat|Rajasthan|"
                    + "Uttar\\s*Pradesh|Madhya\\s*Pradesh|West\\s*Bengal|Bihar|Odisha|Orissa|Punjab|Haryana|"
                    + "Jharkhand|Chhattisgarh|Assam|Uttarakhand|Himachal\\s*Pradesh|Tripura|Meghalaya|"
                    + "Manipur|Nagaland|Arunachal\\s*Pradesh|Mizoram|Sikkim|Goa|Pondicherry|Puducherry|"
                    + "Jammu\\s*(?:and|&)\\s*Kashmir|Ladakh|Chandigarh|India|IND)$",
            Pattern.CASE_INSENSITIVE
    );

    private String cleanCity(String city) {
        if (city == null || city.isBlank()) return "";
        String cleaned = city.replaceAll("\\s*\\([^)]*\\)", "")
                .replaceAll("\\b\\d{6}\\b", "")
                .trim();

        String[] rawParts = cleaned.contains(",")
                ? cleaned.split(",")
                : cleaned.split("\\s*-\\s*|\\s*/\\s*");

        List<String> parts = new ArrayList<>();
        for (String p : rawParts) {
            String t = p.trim();
            if (!t.isEmpty()) {
                parts.add(t);
            }
        }

        boolean strippedState = false;
        while (parts.size() > 1 && INDIAN_STATE_PATTERN.matcher(parts.get(parts.size() - 1)).matches()) {
            parts.remove(parts.size() - 1);
            strippedState = true;
        }

        if (parts.isEmpty()) {
            return city.trim();
        }
        if (parts.size() == 1) {
            return parts.get(0);
        }

        String last = parts.get(parts.size() - 1);
        String first = parts.get(0);
        boolean firstLooksStreetOrDoor = first.matches("^(?i)(?:#?\\d+[A-Za-z/\\-]*|plot\\b.*|no\\.?\\s*\\d+.*|flat\\b.*|door\\b.*|block\\b.*|sector\\b.*)")
                || first.matches("(?i).*\\b(?:rd|road|st|street|main|cross|lane|ave|avenue|nagar|colony|layout|phase|stage)\\b.*");

        if (strippedState || firstLooksStreetOrDoor || parts.size() >= 2) {
            return last;
        }
        return first;
    }

    private String resolveVehicleDisplayName(Booking booking) {
        String rawModel = null;
        if (booking.getAssignedVehicle() != null && booking.getAssignedVehicle().getModel() != null) {
            rawModel = booking.getAssignedVehicle().getModel().trim();
        } else if (booking.getManualVehicleModel() != null && !booking.getManualVehicleModel().isBlank()) {
            rawModel = booking.getManualVehicleModel().trim();
        }

        String category = booking.getVehicleCategory() != null ? booking.getVehicleCategory().trim() : null;
        if (category == null && booking.getAssignedVehicle() != null && booking.getAssignedVehicle().getVehicleType() != null) {
            category = booking.getAssignedVehicle().getVehicleType().trim();
        }

        boolean isGeneric = rawModel == null || rawModel.isBlank()
                || rawModel.equalsIgnoreCase("Commercial Vehicle")
                || rawModel.equalsIgnoreCase("Commercial Fleet")
                || rawModel.equalsIgnoreCase("Commercial AC Fleet")
                || rawModel.equalsIgnoreCase("Commercial")
                || rawModel.equalsIgnoreCase("Fleet")
                || rawModel.equalsIgnoreCase("Vehicle")
                || rawModel.equalsIgnoreCase("Cab")
                || rawModel.equalsIgnoreCase("Car");

        if (!isGeneric) {
            return rawModel;
        }

        return formatCategoryName(category);
    }

    private String formatCategoryName(String cat) {
        if (cat == null || cat.isBlank()) return "AC Cab";
        String upper = cat.toUpperCase();
        if (upper.contains("SUV_6") || upper.equals("SUV-6") || upper.equals("SUV6")) return "SUV (6 Seater)";
        if (upper.contains("SUV_7") || upper.equals("SUV-7") || upper.equals("SUV7")) return "SUV (7 Seater)";
        if (upper.contains("SUV")) return "SUV (6 Seater)";
        if (upper.contains("SEDAN")) return "Sedan (Dzire / Etios)";
        if (upper.contains("INNOVA")) return "Innova Crysta";
        if (upper.contains("HATCHBACK")) return "Hatchback (WagonR / Swift)";
        if (upper.contains("TEMPO") || upper.contains("TRAVELLER")) return "Tempo Traveller";
        return cat.replace("_", " ");
    }

    private Integer resolveBookedDistanceKm(Booking booking) {
        if (booking.getActualKm() != null && booking.getActualKm() > 0) {
            return (int) Math.round(booking.getActualKm());
        }
        if (booking.getSpecialInstructions() != null) {
            java.util.regex.Matcher mDist = java.util.regex.Pattern.compile("Distance:\\s*(\\d+(\\.\\d+)?)\\s*km", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(booking.getSpecialInstructions());
            if (mDist.find()) {
                try {
                    return (int) Math.round(Double.parseDouble(mDist.group(1)));
                } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private BigDecimal resolveExtraKmRate(Booking booking) {
        if (booking.getExtraKmRate() != null && booking.getExtraKmRate().compareTo(BigDecimal.ZERO) > 0) {
            return booking.getExtraKmRate();
        }
        if (booking.getSpecialInstructions() != null) {
            java.util.regex.Matcher mRate = java.util.regex.Pattern.compile("Rate:\\s*₹?(\\d+(\\.\\d+)?)", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(booking.getSpecialInstructions());
            if (mRate.find()) {
                try {
                    return new BigDecimal(mRate.group(1));
                } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private int resolveRentalDays(Booking booking) {
        if (booking == null) return 1;
        if (booking.getSpecialInstructions() != null) {
            java.util.regex.Matcher dm = java.util.regex.Pattern.compile("(?:Rental Days:\\s*|\\()(\\d+)\\s*Days?", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(booking.getSpecialInstructions());
            if (dm.find()) {
                try {
                    return Integer.parseInt(dm.group(1));
                } catch (Exception ignored) {}
            }
        }
        if (booking.getDropAddress() != null) {
            java.util.regex.Matcher dm = java.util.regex.Pattern.compile("(\\d+)\\s*Days?", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(booking.getDropAddress());
            if (dm.find()) {
                try {
                    return Integer.parseInt(dm.group(1));
                } catch (Exception ignored) {}
            }
        }
        if (booking.getReturnDateTime() != null && booking.getPickupDateTime() != null) {
            long diffDays = java.time.temporal.ChronoUnit.DAYS.between(booking.getPickupDateTime().toLocalDate(), booking.getReturnDateTime().toLocalDate());
            if (diffDays > 0) {
                return (int) diffDays;
            }
        }
        return 1;
    }
}
