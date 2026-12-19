package com.grabrentals.payment.service;

import com.grabrentals.common.exception.BadRequestException;
import com.grabrentals.common.exception.ResourceNotFoundException;
import com.grabrentals.customer.dto.BookingCreateRequest;
import com.grabrentals.customer.dto.BookingResponse;
import com.grabrentals.customer.entity.Booking;
import com.grabrentals.customer.entity.BookingStatus;
import com.grabrentals.customer.repository.BookingRepository;
import com.grabrentals.customer.service.CustomerBookingService;
import com.grabrentals.invoice.service.InvoicePdfGeneratorService;
import com.grabrentals.notification.service.SmsNotificationService;
import com.grabrentals.notification.service.WhatsAppNotificationService;
import com.grabrentals.payment.entity.PaymentTransaction;
import com.grabrentals.payment.repository.PaymentTransactionRepository;
import com.grabrentals.user.entity.User;
import com.razorpay.Invoice;
import com.razorpay.Order;
import com.razorpay.Payment;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;
import com.razorpay.Refund;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.json.JSONArray;
import org.json.JSONObject;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class RazorpayPaymentService {

    private final BookingRepository bookingRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;

    @Autowired(required = false)
    private RazorpayClient razorpayClient;

    @Autowired(required = false)
    private CustomerBookingService customerBookingService;

    @Autowired(required = false)
    private com.grabrentals.customer.service.FareVerificationService fareVerificationService;

    @Autowired(required = false)
    private InvoicePdfGeneratorService invoicePdfGeneratorService;

    @Autowired(required = false)
    private WhatsAppNotificationService whatsAppNotificationService;

    @Autowired(required = false)
    private SmsNotificationService smsNotificationService;

    @Value("${app.razorpay.key-id:}")
    private String keyId;

    @Value("${app.razorpay.key-secret:}")
    private String keySecret;

    @Value("${app.razorpay.webhook-secret:grab_rzp_webhook_secret_2026}")
    private String webhookSecret;

    private final SecureRandom random = new SecureRandom();

    @Transactional
    public Map<String, Object> createOrderForNewBooking(BookingCreateRequest req, String paymentType, User customer) {
        if (razorpayClient == null || keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            throw new BadRequestException("Razorpay is not configured on the server. Please switch to Manual UPI or configure RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET.");
        }
        String normalizedType = normalizePaymentType(paymentType);
        if (req.getTotalFare() == null || req.getTotalFare().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException("Total fare must be greater than zero.");
        }
        if (fareVerificationService != null) {
            fareVerificationService.verifyOrReject(req, customer);
        }

        String ref = generateBookingReference();
        BigDecimal totalFare = req.getTotalFare().setScale(2, RoundingMode.HALF_UP);
        BigDecimal expectedPayable = computeExpectedPayable(totalFare, null, normalizedType);
        BigDecimal due = totalFare.subtract(expectedPayable).max(BigDecimal.ZERO);

        BigDecimal vendorPayout = req.getVendorPayout();
        if (vendorPayout == null) {
            vendorPayout = totalFare.multiply(new BigDecimal("0.70")).setScale(2, RoundingMode.HALF_UP);
        }

        Booking draft = Booking.builder()
                .bookingReference(ref)
                .customer(customer)
                .tripType(req.getTripType())
                .pickupCity(req.getPickupCity())
                .dropCity(req.getDropCity())
                .stops(req.getStops())
                .pickupAddress(req.getPickupAddress())
                .pickupLat(req.getPickupLat())
                .pickupLng(req.getPickupLng())
                .pickupDoorNo(req.getPickupDoorNo())
                .pickupStreet(req.getPickupStreet())
                .pickupArea(req.getPickupArea())
                .pickupLandmark(req.getPickupLandmark())
                .pickupPincode(req.getPickupPincode())
                .dropAddress(req.getDropAddress())
                .dropPincode(req.getDropPincode())
                .pickupDateTime(req.getPickupDateTime())
                .returnDateTime(req.getReturnDateTime())
                .vehicleCategory(req.getVehicleCategory())
                .passengerCount(req.getPassengerCount() != null ? req.getPassengerCount() : 1)
                .passengerName(req.getPassengerName() != null && !req.getPassengerName().isBlank() ? req.getPassengerName() : (customer != null ? customer.getName() : "Guest"))
                .passengerPhone(req.getPassengerPhone() != null && !req.getPassengerPhone().isBlank() ? req.getPassengerPhone() : (customer != null ? customer.getPhone() : ""))
                .totalFare(totalFare)
                .vendorPayout(vendorPayout)
                .advancePaid(BigDecimal.ZERO)
                .dueAmount(totalFare)
                .paymentStatus("PENDING")
                .paymentMethod("RAZORPAY")
                .couponCode(req.getCouponCode() != null && !req.getCouponCode().isBlank() ? req.getCouponCode().trim().toUpperCase() : null)
                .couponDiscount(req.getCouponDiscount())
                .isPetFriendly(Boolean.TRUE.equals(req.getIsPetFriendly()))
                .petType(req.getPetType())
                .petCount(req.getPetCount() != null ? req.getPetCount() : 1)
                .petCharge(req.getPetCharge() != null ? req.getPetCharge() : BigDecimal.ZERO)
                .vendorPetPayout(req.getVendorPetPayout() != null ? req.getVendorPetPayout() : BigDecimal.ZERO)
                .status(BookingStatus.PENDING_PAYMENT)
                .specialInstructions(req.getSpecialInstructions())
                .build();

        if (customerBookingService != null && req.getVendorPayout() == null) {
            try {
                BigDecimal tariffPayout = customerBookingService.calculateVendorPayoutForBooking(draft, null);
                if (tariffPayout != null && tariffPayout.compareTo(BigDecimal.ZERO) > 0) {
                    draft.setVendorPayout(tariffPayout);
                }
            } catch (Exception ignored) {}
        }

        Booking saved = bookingRepository.save(draft);
        return createOrReuseRazorpayOrder(saved, expectedPayable, normalizedType);
    }

    @Transactional
    public Map<String, Object> createOrderForExistingBooking(String bookingReference, String paymentType) {
        if (razorpayClient == null || keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            throw new BadRequestException("Razorpay is not configured on the server.");
        }
        Booking booking = bookingRepository.findByBookingReference(bookingReference)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + bookingReference));

        String normalizedType = normalizePaymentType(paymentType != null ? paymentType : "BALANCE");
        BigDecimal total = booking.getFinalTotalFare() != null && booking.getFinalTotalFare().compareTo(BigDecimal.ZERO) > 0
                ? booking.getFinalTotalFare()
                : booking.getTotalFare();
        BigDecimal paid = booking.getAdvancePaid() != null ? booking.getAdvancePaid() : BigDecimal.ZERO;
        BigDecimal remaining = total.subtract(paid).max(BigDecimal.ZERO);

        BigDecimal expectedPayable = "BALANCE".equals(normalizedType)
                ? remaining
                : computeExpectedPayable(total, paid, normalizedType);
        if (expectedPayable.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException("No pending balance remains for this booking.");
        }
        return createOrReuseRazorpayOrder(booking, expectedPayable, normalizedType);
    }

    private Map<String, Object> createOrReuseRazorpayOrder(Booking booking, BigDecimal amountInr, String transactionType) {
        long amountInPaise = toPaise(amountInr);
        if (amountInPaise < 100) {
            throw new BadRequestException("Minimum payable amount is ₹1.00.");
        }

        // Safeguard 9: Reuse pending order created within the last 15 minutes for the same amount & type
        Instant cutoff = Instant.now().minus(15, ChronoUnit.MINUTES);
        Optional<PaymentTransaction> reusable = paymentTransactionRepository
                .findByBookingReferenceOrderByCreatedAtDesc(booking.getBookingReference())
                .stream()
                .filter(tx -> "PENDING".equalsIgnoreCase(tx.getStatus()))
                .filter(tx -> transactionType.equalsIgnoreCase(tx.getTransactionType()))
                .filter(tx -> tx.getCreatedAt() != null && tx.getCreatedAt().isAfter(cutoff))
                .filter(tx -> tx.getAmount() != null && toPaise(tx.getAmount()) == amountInPaise)
                .findFirst();

        String orderId;
        String invoiceId = null;
        if (reusable.isPresent()) {
            orderId = reusable.get().getRazorpayOrderId();
            invoiceId = reusable.get().getRazorpayInvoiceId();
        } else {
            try {
                JSONObject notes = new JSONObject();
                notes.put("bookingRef", booking.getBookingReference());
                notes.put("type", transactionType);

                try {
                    JSONObject invoiceRequest = new JSONObject();
                    invoiceRequest.put("type", "invoice");
                    invoiceRequest.put("currency", "INR");
                    invoiceRequest.put("sms_notify", 0);
                    invoiceRequest.put("email_notify", 0);
                    invoiceRequest.put("receipt", booking.getBookingReference() + "-" + transactionType);

                    JSONObject customerObj = new JSONObject();
                    String custName = booking.getPassengerName() != null && !booking.getPassengerName().isBlank()
                            ? booking.getPassengerName().trim() : "Grab Rentals Customer";
                    customerObj.put("name", custName);
                    if (booking.getPassengerPhone() != null && !booking.getPassengerPhone().isBlank()) {
                        customerObj.put("contact", booking.getPassengerPhone().trim());
                    }
                    if (booking.getCustomer() != null && booking.getCustomer().getEmail() != null
                            && !booking.getCustomer().getEmail().isBlank()) {
                        customerObj.put("email", booking.getCustomer().getEmail().trim());
                    }
                    invoiceRequest.put("customer", customerObj);

                    JSONObject item = new JSONObject();
                    item.put("name", "Grab Rentals Booking #" + booking.getBookingReference() + " (" + transactionType + ")");
                    item.put("amount", amountInPaise);
                    item.put("currency", "INR");
                    item.put("quantity", 1);
                    invoiceRequest.put("line_items", new JSONArray().put(item));
                    invoiceRequest.put("notes", notes);

                    Invoice rzpInvoice = razorpayClient.invoices.create(invoiceRequest);
                    invoiceId = rzpInvoice.get("id");
                    orderId = rzpInvoice.get("order_id");
                } catch (Exception invEx) {
                    log.warn("Razorpay invoice creation fallback to direct order for {}: {}", booking.getBookingReference(), invEx.getMessage());
                    JSONObject orderRequest = new JSONObject();
                    orderRequest.put("amount", amountInPaise);
                    orderRequest.put("currency", "INR");
                    orderRequest.put("receipt", booking.getBookingReference());
                    orderRequest.put("notes", notes);

                    Order rzpOrder = razorpayClient.orders.create(orderRequest);
                    orderId = rzpOrder.get("id");
                }

                PaymentTransaction tx = PaymentTransaction.builder()
                        .bookingReference(booking.getBookingReference())
                        .razorpayOrderId(orderId)
                        .razorpayInvoiceId(invoiceId)
                        .transactionType(transactionType)
                        .amount(amountInr.setScale(2, RoundingMode.HALF_UP))
                        .currency("INR")
                        .status("PENDING")
                        .build();
                paymentTransactionRepository.save(tx);

                booking.setRazorpayOrderId(orderId);
                bookingRepository.save(booking);
            } catch (RazorpayException ex) {
                log.error("Failed to create Razorpay order for {}: {}", booking.getBookingReference(), ex.getMessage());
                throw new BadRequestException("Could not initiate Razorpay order: " + ex.getMessage());
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("orderId", orderId);
        if (invoiceId != null) {
            result.put("invoiceId", invoiceId);
        }
        result.put("amount", amountInPaise);
        result.put("amountInr", amountInr.setScale(2, RoundingMode.HALF_UP));
        result.put("currency", "INR");
        result.put("keyId", keyId);
        result.put("bookingReference", booking.getBookingReference());
        return result;
    }

    @Transactional
    public BookingResponse verifyPayment(String razorpayOrderId, String razorpayPaymentId, String razorpaySignature, String bookingReference) {
        if (razorpayPaymentId == null || razorpayPaymentId.isBlank()) {
            throw new BadRequestException("Missing Razorpay payment ID.");
        }

        String resolvedOrderId = (razorpayOrderId != null && !razorpayOrderId.isBlank()) ? razorpayOrderId.trim() : null;
        PaymentTransaction tx = null;
        if (resolvedOrderId != null) {
            tx = paymentTransactionRepository.findByRazorpayOrderId(resolvedOrderId).orElse(null);
        }
        if (tx == null && bookingReference != null && !bookingReference.isBlank()) {
            tx = paymentTransactionRepository.findByBookingReferenceOrderByCreatedAtDesc(bookingReference.trim())
                    .stream()
                    .filter(t -> "PENDING".equalsIgnoreCase(t.getStatus()))
                    .findFirst()
                    .orElse(null);
            if (tx != null && resolvedOrderId == null) {
                resolvedOrderId = tx.getRazorpayOrderId();
            }
        }
        if (tx == null) {
            throw new ResourceNotFoundException("Payment order not found: " + (resolvedOrderId != null ? resolvedOrderId : bookingReference));
        }

        boolean signatureValid = razorpaySignature != null && !razorpaySignature.isBlank()
                && resolvedOrderId != null
                && verifyCheckoutSignature(resolvedOrderId, razorpayPaymentId, razorpaySignature, keySecret);

        if (!signatureValid) {
            if (razorpayClient == null) {
                throw new BadRequestException("Invalid Razorpay payment signature.");
            }
            try {
                Payment fetched = razorpayClient.payments.fetch(razorpayPaymentId.trim());
                Object rawStatus = fetched.get("status");
                String fetchedStatus = rawStatus != null ? String.valueOf(rawStatus) : "";
                Object rawOrderId = fetched.has("order_id") ? fetched.<Object>get("order_id") : null;
                String fetchedOrderId = rawOrderId != null ? String.valueOf(rawOrderId) : null;
                Object rawInvoiceId = fetched.has("invoice_id") ? fetched.<Object>get("invoice_id") : null;
                String fetchedInvoiceId = rawInvoiceId != null ? String.valueOf(rawInvoiceId) : null;

                if (!"captured".equalsIgnoreCase(fetchedStatus) && !"authorized".equalsIgnoreCase(fetchedStatus)) {
                    throw new BadRequestException("Razorpay payment is not captured (status: " + fetchedStatus + ").");
                }
                boolean orderMatches = fetchedOrderId != null && fetchedOrderId.equals(tx.getRazorpayOrderId());
                boolean invoiceMatches = fetchedInvoiceId != null && fetchedInvoiceId.equals(tx.getRazorpayInvoiceId());
                if (!orderMatches && !invoiceMatches) {
                    throw new BadRequestException("Invalid Razorpay payment signature.");
                }
            } catch (RazorpayException ex) {
                log.error("Failed to verify payment {} with Razorpay API: {}", razorpayPaymentId, ex.getMessage());
                throw new BadRequestException("Invalid Razorpay payment signature.");
            }
        }

        Booking booking = bookingRepository.findByBookingReference(
                bookingReference != null && !bookingReference.isBlank() ? bookingReference : tx.getBookingReference()
        ).orElseThrow(() -> new ResourceNotFoundException("Booking not found for payment verification."));

        return finalizeCapturedPayment(booking, tx, razorpayPaymentId, razorpaySignature);
    }

    @Transactional
    public void processWebhook(String rawBody, String signatureHeader) {
        if (signatureHeader == null || !verifyWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
            throw new BadRequestException("Invalid Razorpay webhook signature.");
        }

        JSONObject payload = new JSONObject(rawBody);
        String event = payload.optString("event", "");
        if (!"payment.captured".equals(event) && !"order.paid".equals(event)) {
            return;
        }

        JSONObject paymentEntity = payload.optJSONObject("payload") != null
                && payload.getJSONObject("payload").optJSONObject("payment") != null
                ? payload.getJSONObject("payload").getJSONObject("payment").optJSONObject("entity")
                : null;
        if (paymentEntity == null) return;

        String orderId = paymentEntity.optString("order_id", "");
        String paymentId = paymentEntity.optString("id", "");
        String method = paymentEntity.optString("method", "RAZORPAY");
        if (orderId.isBlank() || paymentId.isBlank()) return;

        Optional<PaymentTransaction> txOpt = paymentTransactionRepository.findByRazorpayOrderId(orderId);
        if (txOpt.isEmpty()) return;

        PaymentTransaction tx = txOpt.get();
        if (tx.getPaymentMethod() == null && !method.isBlank()) {
            tx.setPaymentMethod(method.toUpperCase());
        }
        Optional<Booking> bookingOpt = bookingRepository.findByBookingReference(tx.getBookingReference());
        bookingOpt.ifPresent(b -> finalizeCapturedPayment(b, tx, paymentId, null));
    }

    @Transactional
    public Map<String, Object> initiateRefund(String bookingReference, BigDecimal amountInr, String reason) {
        if (razorpayClient == null) {
            throw new BadRequestException("Razorpay client is not configured.");
        }
        Booking booking = bookingRepository.findByBookingReference(bookingReference)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found: " + bookingReference));

        String paymentId = booking.getRazorpayPaymentId();
        if (paymentId == null || paymentId.isBlank()) {
            paymentId = paymentTransactionRepository.findByBookingReferenceOrderByCreatedAtDesc(bookingReference)
                    .stream()
                    .filter(t -> "SUCCESS".equalsIgnoreCase(t.getStatus()) && t.getRazorpayPaymentId() != null)
                    .map(PaymentTransaction::getRazorpayPaymentId)
                    .findFirst()
                    .orElse(null);
        }
        if (paymentId == null || paymentId.isBlank()) {
            throw new BadRequestException("No captured Razorpay payment found for booking " + bookingReference);
        }

        try {
            JSONObject refundReq = new JSONObject();
            if (amountInr != null && amountInr.compareTo(BigDecimal.ZERO) > 0) {
                refundReq.put("amount", toPaise(amountInr));
            }
            if (reason != null && !reason.isBlank()) {
                JSONObject notes = new JSONObject();
                notes.put("reason", reason);
                refundReq.put("notes", notes);
            }
            Refund refund = razorpayClient.payments.refund(paymentId, refundReq);
            String refundId = refund.get("id");

            PaymentTransaction refundTx = PaymentTransaction.builder()
                    .bookingReference(bookingReference)
                    .razorpayOrderId(booking.getRazorpayOrderId() != null ? booking.getRazorpayOrderId() : "REFUND")
                    .razorpayPaymentId(paymentId)
                    .transactionType("REFUND")
                    .amount(amountInr != null ? amountInr : booking.getAdvancePaid())
                    .currency("INR")
                    .status("REFUNDED")
                    .refundId(refundId)
                    .build();
            paymentTransactionRepository.save(refundTx);

            Map<String, Object> out = new LinkedHashMap<>();
            out.put("refundId", refundId);
            out.put("paymentId", paymentId);
            out.put("bookingReference", bookingReference);
            return out;
        } catch (RazorpayException ex) {
            throw new BadRequestException("Razorpay refund failed: " + ex.getMessage());
        }
    }

    /**
     * Safeguard 4: Expire abandoned PENDING_PAYMENT draft bookings older than 20 minutes.
     */
    @Scheduled(cron = "0 */15 * * * *")
    @Transactional
    public void cleanupExpiredOrders() {
        Instant cutoff = Instant.now().minus(20, ChronoUnit.MINUTES);
        List<Booking> staleDrafts = bookingRepository.findByStatusOrderByCreatedAtDesc(BookingStatus.PENDING_PAYMENT);
        int expiredCount = 0;
        for (Booking b : staleDrafts) {
            if (b.getCreatedAt() != null && b.getCreatedAt().isBefore(cutoff)) {
                boolean hasSuccessTx = paymentTransactionRepository
                        .findByBookingReferenceOrderByCreatedAtDesc(b.getBookingReference())
                        .stream()
                        .anyMatch(tx -> "SUCCESS".equalsIgnoreCase(tx.getStatus()));
                if (!hasSuccessTx) {
                    b.setStatus(BookingStatus.EXPIRED);
                    bookingRepository.save(b);
                    expiredCount++;
                }
            }
        }
        if (expiredCount > 0) {
            log.info("Razorpay cleanup: marked {} abandoned PENDING_PAYMENT bookings as EXPIRED.", expiredCount);
        }
    }

    private BookingResponse finalizeCapturedPayment(Booking booking, PaymentTransaction tx, String paymentId, String signature) {
        if ("SUCCESS".equalsIgnoreCase(tx.getStatus())) {
            return BookingResponse.fromEntity(booking);
        }

        tx.setStatus("SUCCESS");
        tx.setRazorpayPaymentId(paymentId);
        if (signature != null) tx.setRazorpaySignature(signature);
        paymentTransactionRepository.save(tx);

        BigDecimal currentPaid = booking.getAdvancePaid() != null ? booking.getAdvancePaid() : BigDecimal.ZERO;
        BigDecimal newPaid = currentPaid.add(tx.getAmount() != null ? tx.getAmount() : BigDecimal.ZERO);
        BigDecimal total = booking.getFinalTotalFare() != null && booking.getFinalTotalFare().compareTo(BigDecimal.ZERO) > 0
                ? booking.getFinalTotalFare()
                : booking.getTotalFare();
        BigDecimal newDue = total.subtract(newPaid).max(BigDecimal.ZERO);

        booking.setAdvancePaid(newPaid);
        booking.setDueAmount(newDue);
        booking.setRazorpayOrderId(tx.getRazorpayOrderId());
        booking.setRazorpayPaymentId(paymentId);
        if (signature != null) booking.setRazorpaySignature(signature);
        booking.setPaymentMethod("RAZORPAY");
        booking.setPaymentVerifiedAt(Instant.now());
        booking.setPaymentVerifiedBy("RAZORPAY");
        booking.setPaymentStatus(newDue.compareTo(BigDecimal.ZERO) <= 0 ? "FULL_PAID" : "ADVANCE_PAID");

        boolean wasDraft = booking.getStatus() == BookingStatus.PENDING_PAYMENT;
        if (wasDraft) {
            booking.setStatus(BookingStatus.PENDING_ALLOCATION);
        }

        Booking saved = bookingRepository.save(booking);

        if (wasDraft) {
            try {
                if (invoicePdfGeneratorService != null && whatsAppNotificationService != null) {
                    whatsAppNotificationService.sendScenario1BookingEstimate(saved, null);
                }
            } catch (Exception ex) {
                log.warn("WhatsApp dispatch failed after Razorpay payment for {}: {}", saved.getBookingReference(), ex.getMessage());
            }
            try {
                if (smsNotificationService != null) {
                    smsNotificationService.sendBookingConfirmationSms(saved);
                }
            } catch (Exception ex) {
                log.warn("SMS dispatch failed after Razorpay payment for {}: {}", saved.getBookingReference(), ex.getMessage());
            }
        }

        return BookingResponse.fromEntity(saved);
    }

    public static long toPaise(BigDecimal amountInr) {
        if (amountInr == null) return 0L;
        return amountInr.setScale(2, RoundingMode.HALF_UP)
                .multiply(BigDecimal.valueOf(100))
                .longValueExact();
    }

    public static BigDecimal computeExpectedPayable(BigDecimal totalFare, BigDecimal alreadyPaid, String paymentType) {
        if (totalFare == null) return BigDecimal.ZERO;
        if ("ADVANCE".equalsIgnoreCase(paymentType)) {
            if (totalFare.compareTo(BigDecimal.ONE) <= 0) {
                return BigDecimal.ONE;
            }
            return totalFare.multiply(new BigDecimal("0.25")).setScale(0, RoundingMode.HALF_UP);
        }
        if ("BALANCE".equalsIgnoreCase(paymentType)) {
            BigDecimal paid = alreadyPaid != null ? alreadyPaid : BigDecimal.ZERO;
            return totalFare.subtract(paid).max(BigDecimal.ZERO);
        }
        return totalFare.setScale(2, RoundingMode.HALF_UP);
    }

    public static boolean verifyCheckoutSignature(String orderId, String paymentId, String signature, String secret) {
        if (orderId == null || paymentId == null || signature == null || secret == null || secret.isBlank()) {
            return false;
        }
        return hmacSha256Hex(orderId + "|" + paymentId, secret)
                .map(expected -> MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), signature.trim().getBytes(StandardCharsets.UTF_8)))
                .orElse(false);
    }

    public static boolean verifyWebhookSignature(String rawBody, String signature, String secret) {
        if (rawBody == null || signature == null || secret == null || secret.isBlank()) {
            return false;
        }
        return hmacSha256Hex(rawBody, secret)
                .map(expected -> MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), signature.trim().getBytes(StandardCharsets.UTF_8)))
                .orElse(false);
    }

    private static Optional<String> hmacSha256Hex(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(raw.length * 2);
            for (byte b : raw) {
                sb.append(String.format("%02x", b));
            }
            return Optional.of(sb.toString());
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    private String normalizePaymentType(String paymentType) {
        if (paymentType == null) return "FULL";
        String up = paymentType.trim().toUpperCase();
        if ("ADVANCE".equals(up) || "PART".equals(up)) return "ADVANCE";
        if ("BALANCE".equals(up)) return "BALANCE";
        return "FULL";
    }

    private String generateBookingReference() {
        String chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        StringBuilder suffix = new StringBuilder(5);
        for (int i = 0; i < 5; i++) {
            suffix.append(chars.charAt(random.nextInt(chars.length())));
        }
        return "GR-2026-" + suffix;
    }
}
