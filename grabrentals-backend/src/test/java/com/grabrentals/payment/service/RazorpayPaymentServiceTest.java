package com.grabrentals.payment.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

class RazorpayPaymentServiceTest {

    private static String sign(String data, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(raw.length * 2);
        for (byte b : raw) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    @Test
    @DisplayName("Verify paise conversion and ADVANCE/FULL/BALANCE math")
    void testPaiseAndPayableMath() {
        assertEquals(149950L, RazorpayPaymentService.toPaise(new BigDecimal("1499.50")));
        assertEquals(new BigDecimal("1000"), RazorpayPaymentService.computeExpectedPayable(new BigDecimal("4000.00"), BigDecimal.ZERO, "ADVANCE"));
        assertEquals(new BigDecimal("4000.00"), RazorpayPaymentService.computeExpectedPayable(new BigDecimal("4000.00"), BigDecimal.ZERO, "FULL"));
        assertEquals(new BigDecimal("3000.00"), RazorpayPaymentService.computeExpectedPayable(new BigDecimal("4000.00"), new BigDecimal("1000.00"), "BALANCE"));
    }

    @Test
    @DisplayName("Verify HMAC-SHA256 checkout & webhook signatures")
    void testHmacSignatures() throws Exception {
        String secret = "test_secret_key_123";
        String orderId = "order_OPxy1234abcd";
        String paymentId = "pay_OPxy5678efgh";
        String validSig = sign(orderId + "|" + paymentId, secret);

        assertTrue(RazorpayPaymentService.verifyCheckoutSignature(orderId, paymentId, validSig, secret));
        assertFalse(RazorpayPaymentService.verifyCheckoutSignature(orderId, paymentId, validSig + "x", secret));
        assertFalse(RazorpayPaymentService.verifyCheckoutSignature(orderId, paymentId, validSig, "wrong_secret"));

        String rawWebhook = "{\"event\":\"payment.captured\"}";
        String webhookSig = sign(rawWebhook, "webhook_secret_456");
        assertTrue(RazorpayPaymentService.verifyWebhookSignature(rawWebhook, webhookSig, "webhook_secret_456"));
        assertFalse(RazorpayPaymentService.verifyWebhookSignature(rawWebhook, "tampered", "webhook_secret_456"));
    }
}
