package com.grabrentals.payment.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.grabrentals.common.exception.UserNotFoundException;
import com.grabrentals.common.response.ApiResponse;
import com.grabrentals.customer.dto.BookingCreateRequest;
import com.grabrentals.customer.dto.BookingResponse;
import com.grabrentals.payment.service.RazorpayPaymentService;
import com.grabrentals.security.CustomUserDetails;
import com.grabrentals.user.entity.User;
import com.grabrentals.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.Map;

@Slf4j
@RestController
@RequiredArgsConstructor
public class RazorpayPaymentController {

    private final RazorpayPaymentService razorpayPaymentService;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    @PostMapping("/api/customer/payments/razorpay/create-order")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createCustomerOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody Map<String, Object> body
    ) {
        User customer = userRepository.findById(userDetails.getId())
                .orElseThrow(() -> new UserNotFoundException("User not found"));
        BookingCreateRequest bookingReq = objectMapper.convertValue(body.get("bookingPayload"), BookingCreateRequest.class);
        String paymentType = body.get("paymentType") != null ? body.get("paymentType").toString() : "FULL";
        Map<String, Object> order = razorpayPaymentService.createOrderForNewBooking(bookingReq, paymentType, customer);
        return ResponseEntity.ok(ApiResponse.success("Razorpay order created successfully", order));
    }

    @PostMapping("/api/customer/payments/razorpay/verify-payment")
    public ResponseEntity<ApiResponse<BookingResponse>> verifyCustomerPayment(
            @RequestBody Map<String, String> body
    ) {
        BookingResponse response = razorpayPaymentService.verifyPayment(
                body.get("razorpayOrderId"),
                body.get("razorpayPaymentId"),
                body.get("razorpaySignature"),
                body.get("bookingReference")
        );
        return ResponseEntity.ok(ApiResponse.success("Payment verified and booking confirmed", response));
    }

    @PostMapping("/api/public/payments/razorpay/create-order")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createPublicOrder(
            @RequestBody Map<String, Object> body
    ) {
        String bookingRef = body.get("bookingReference") != null ? body.get("bookingReference").toString() : null;
        String paymentType = body.get("paymentType") != null ? body.get("paymentType").toString() : "BALANCE";
        Map<String, Object> order = razorpayPaymentService.createOrderForExistingBooking(bookingRef, paymentType);
        return ResponseEntity.ok(ApiResponse.success("Razorpay order created successfully", order));
    }

    @PostMapping("/api/public/payments/razorpay/verify-payment")
    public ResponseEntity<ApiResponse<BookingResponse>> verifyPublicPayment(
            @RequestBody Map<String, String> body
    ) {
        BookingResponse response = razorpayPaymentService.verifyPayment(
                body.get("razorpayOrderId"),
                body.get("razorpayPaymentId"),
                body.get("razorpaySignature"),
                body.get("bookingReference")
        );
        return ResponseEntity.ok(ApiResponse.success("Payment verified successfully", response));
    }

    @PostMapping("/api/public/payments/razorpay/webhook")
    public ResponseEntity<ApiResponse<String>> handleWebhook(
            @RequestBody String rawBody,
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature
    ) {
        razorpayPaymentService.processWebhook(rawBody, signature);
        return ResponseEntity.ok(ApiResponse.success("Webhook processed", "OK"));
    }

    @PostMapping("/api/admin/payments/razorpay/refund")
    public ResponseEntity<ApiResponse<Map<String, Object>>> initiateAdminRefund(
            @RequestBody Map<String, Object> body
    ) {
        String bookingRef = body.get("bookingReference") != null ? body.get("bookingReference").toString() : null;
        BigDecimal amount = body.get("amount") != null ? new BigDecimal(body.get("amount").toString()) : null;
        String reason = body.get("reason") != null ? body.get("reason").toString() : null;
        Map<String, Object> refund = razorpayPaymentService.initiateRefund(bookingRef, amount, reason);
        return ResponseEntity.ok(ApiResponse.success("Refund initiated successfully", refund));
    }
}
