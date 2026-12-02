package com.grabrentals.notification.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.grabrentals.customer.entity.Booking;
import com.grabrentals.user.entity.User;
import com.grabrentals.vendor.entity.Driver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSession;
import java.math.BigDecimal;
import java.net.Authenticator;
import java.net.CookieHandler;
import java.net.ProxySelector;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.concurrent.Flow;

import static org.junit.jupiter.api.Assertions.*;

class WhatsAppNotificationServiceTest {

    private WhatsAppNotificationService whatsAppService;

    @BeforeEach
    void setUp() {
        whatsAppService = new WhatsAppNotificationService(new ObjectMapper());
    }

    @Test
    @DisplayName("Format recipient phone numbers to 91XXXXXXXXXX correctly")
    void testFormatRecipientPhone() {
        assertEquals("919345004690", whatsAppService.formatRecipientPhone("9345004690"));
        assertEquals("919345004690", whatsAppService.formatRecipientPhone("+919345004690"));
        assertEquals("919345004690", whatsAppService.formatRecipientPhone("919345004690"));
        assertEquals("919345004690", whatsAppService.formatRecipientPhone("09345004690"));
        assertEquals("919345004690", whatsAppService.formatRecipientPhone("+91 93450 04690"));
    }

    @Test
    @DisplayName("Resolve customer name and recipient phone from booking fallback cascade")
    void testResolveRecipientAndName() {
        User customer = User.builder()
                .id(UUID.randomUUID())
                .name("Arun Kumar")
                .phone("9876543210")
                .build();

        Booking bookingWithPassenger = Booking.builder()
                .bookingReference("GBR-TEST-001")
                .passengerName("Rahul")
                .passengerPhone("9345004690")
                .customer(customer)
                .pickupCity("Bengaluru Airport")
                .dropCity("Mysore")
                .totalFare(new BigDecimal("4500.00"))
                .build();

        assertEquals("919345004690", whatsAppService.resolveRecipientPhone(bookingWithPassenger, null));
        assertEquals("Rahul", whatsAppService.resolveCustomerName(bookingWithPassenger));

        Booking bookingWithoutPassenger = Booking.builder()
                .bookingReference("GBR-TEST-002")
                .customer(customer)
                .totalFare(new BigDecimal("4500.00"))
                .build();

        assertEquals("919876543210", whatsAppService.resolveRecipientPhone(bookingWithoutPassenger, null));
        assertEquals("Arun Kumar", whatsAppService.resolveCustomerName(bookingWithoutPassenger));
    }

    @Test
    @DisplayName("Stage 1: sendBookingConfirmationBill dispatches booking_details template safely")
    void testStage1BookingDetailsTemplateSafeExecution() {
        Booking booking = Booking.builder()
                .bookingReference("GRB1025")
                .passengerName("Rahul")
                .passengerPhone("9345004690")
                .pickupCity("Bengaluru Airport")
                .dropCity("Mysore")
                .pickupDateTime(LocalDateTime.of(2026, 11, 15, 8, 30))
                .totalFare(new BigDecimal("4500.00"))
                .build();

        CompletableFuture<Boolean> future = whatsAppService.sendBookingConfirmationBill(booking, null);
        assertNotNull(future);
        assertFalse(future.join()); // false because enabled=false in unconfigured test instance
    }

    @Test
    @DisplayName("Stage 2: sendTripCompletionInvoice dispatches invoice template safely")
    void testStage2InvoiceTemplateSafeExecution() {
        Booking booking = Booking.builder()
                .bookingReference("GRB1025")
                .invoiceNumber("INV-GRB1025")
                .passengerName("Rahul")
                .passengerPhone("9345004690")
                .pickupCity("Bengaluru Airport")
                .dropCity("Mysore")
                .finalTotalFare(new BigDecimal("4760.00"))
                .build();

        CompletableFuture<Boolean> future = whatsAppService.sendTripCompletionInvoice(booking, null);
        assertNotNull(future);
        assertFalse(future.join()); // false because enabled=false in unconfigured test instance
    }

    @Test
    @DisplayName("Scenario Invoicing: Dispatches Scenarios 1, 2, and 3 without throwing")
    void testScenarioInvoicingSafeExecution() {
        Booking booking = Booking.builder()
                .bookingReference("GRB1025")
                .invoiceNumber("INV-GRB1025")
                .passengerName("Rahul")
                .passengerPhone("9345004690")
                .pickupCity("Bengaluru Airport")
                .dropCity("Mysore")
                .totalFare(new BigDecimal("4500.00"))
                .finalTotalFare(new BigDecimal("4760.00"))
                .build();

        CompletableFuture<Boolean> s1 = whatsAppService.sendScenario1BookingEstimate(booking, null);
        assertNotNull(s1);
        assertFalse(s1.join());

        CompletableFuture<Boolean> s2 = whatsAppService.sendScenario2ConfirmedVoucher(booking, null);
        assertNotNull(s2);
        assertFalse(s2.join());

        CompletableFuture<Boolean> s3 = whatsAppService.sendScenario3FinalInvoice(booking, null);
        assertNotNull(s3);
        assertFalse(s3.join());

        CompletableFuture<Boolean> sRouter = whatsAppService.sendScenarioInvoice(booking, 2, null);
        assertNotNull(sRouter);
        assertFalse(sRouter.join());
    }

    @Test
    @DisplayName("Resolve driver phone and name across assignedDriver, linked user, and manual fallback")
    void testResolveDriverPhoneAndName() {
        User driverUser = User.builder()
                .id(UUID.randomUUID())
                .name("Linked Driver")
                .phone("9111122233")
                .build();

        Driver driverWithPhone = Driver.builder()
                .name("  Suresh Babu  ")
                .phone("9888877766")
                .user(driverUser)
                .build();

        Booking bookingAssignedDriver = Booking.builder()
                .bookingReference("GRB-DRV-001")
                .assignedDriver(driverWithPhone)
                .manualDriverName("Manual Driver")
                .manualDriverPhone("9777766655")
                .build();

        assertEquals("919888877766", whatsAppService.resolveDriverPhone(bookingAssignedDriver));
        assertEquals("Suresh Babu", whatsAppService.resolveDriverName(bookingAssignedDriver));

        Driver driverUserFallback = Driver.builder()
                .name(" ")
                .phone("")
                .user(driverUser)
                .build();

        Booking bookingUserFallback = Booking.builder()
                .bookingReference("GRB-DRV-002")
                .assignedDriver(driverUserFallback)
                .manualDriverName("  Raju  ")
                .build();

        assertEquals("919111122233", whatsAppService.resolveDriverPhone(bookingUserFallback));
        assertEquals("Raju", whatsAppService.resolveDriverName(bookingUserFallback));

        Booking bookingManualOnly = Booking.builder()
                .bookingReference("GRB-DRV-003")
                .manualDriverPhone("9777766655")
                .build();

        assertEquals("919777766655", whatsAppService.resolveDriverPhone(bookingManualOnly));
        assertEquals("Driver", whatsAppService.resolveDriverName(bookingManualOnly));

        assertEquals("", whatsAppService.resolveDriverPhone(Booking.builder().build()));
    }

    @Test
    @DisplayName("Driver final invoice reuses customer Meta 'invoice' template and deduplicates matching numbers")
    void testSendDriverFinalInvoiceUsesCustomerTemplateAndDeduplicates() throws Exception {
        CapturingHttpClient stubHttpClient = new CapturingHttpClient();

        ReflectionTestUtils.setField(whatsAppService, "httpClient", stubHttpClient);
        ReflectionTestUtils.setField(whatsAppService, "enabled", true);
        ReflectionTestUtils.setField(whatsAppService, "apiUrl", "https://wa.example.test/messages");
        ReflectionTestUtils.setField(whatsAppService, "apiKey", "test-api-key");
        ReflectionTestUtils.setField(whatsAppService, "sendFinalToDriver", true);

        Driver samePhoneDriver = Driver.builder()
                .name("Suresh")
                .phone("9345004690")
                .build();

        Booking samePhoneBooking = Booking.builder()
                .bookingReference("GRB2026A")
                .passengerName("Rahul")
                .passengerPhone("9345004690")
                .pickupCity("Bengaluru")
                .dropCity("Mysuru")
                .finalTotalFare(new BigDecimal("4760.00"))
                .assignedDriver(samePhoneDriver)
                .build();

        assertFalse(whatsAppService.sendDriverFinalInvoice(samePhoneBooking).join());
        assertTrue(stubHttpClient.requests.isEmpty());

        Driver distinctDriver = Driver.builder()
                .name("Suresh")
                .phone("9888877766")
                .build();

        Booking distinctBooking = Booking.builder()
                .bookingReference("GRB2026B")
                .passengerName("Rahul")
                .passengerPhone("9345004690")
                .pickupCity("Bengaluru, Karnataka")
                .dropCity("Mysuru, Karnataka")
                .finalTotalFare(new BigDecimal("4760.00"))
                .invoicePdfUrl("https://cdn.example.test/GrabRentals_Invoice.pdf")
                .assignedDriver(distinctDriver)
                .build();

        // Also skips if an admin manually overrides targetPhone to the driver's own phone
        assertFalse(whatsAppService.sendDriverFinalInvoice(distinctBooking, "9888877766").join());
        assertTrue(stubHttpClient.requests.isEmpty());

        // Distinct customer vs driver dispatches identical 'invoice' template + GrabRentals_Invoice.pdf
        assertTrue(whatsAppService.sendDriverFinalInvoice(distinctBooking).join());
        assertEquals(1, stubHttpClient.requests.size());

        String rawBody = readRequestBody(stubHttpClient.requests.get(0));
        JsonNode json = new ObjectMapper().readTree(rawBody);
        assertEquals("919888877766", json.get("to").asText());
        assertEquals("invoice", json.get("template").get("name").asText());
        assertEquals("en", json.get("template").get("language").get("code").asText());

        JsonNode components = json.get("template").get("components");
        assertEquals("GrabRentals_Invoice.pdf", components.get(0).get("parameters").get(0).get("document").get("filename").asText());
        assertEquals("https://cdn.example.test/GrabRentals_Invoice.pdf", components.get(0).get("parameters").get(0).get("document").get("link").asText());

        JsonNode bodyParams = components.get(1).get("parameters");
        assertEquals("Suresh", bodyParams.get(0).get("text").asText());
        assertEquals("Bengaluru to Mysuru", bodyParams.get(1).get("text").asText());
        assertEquals("4760", bodyParams.get(2).get("text").asText());

        // Disabled config flag skips driver dispatch cleanly
        ReflectionTestUtils.setField(whatsAppService, "sendFinalToDriver", false);
        assertFalse(whatsAppService.sendDriverFinalInvoice(distinctBooking).join());
        assertEquals(1, stubHttpClient.requests.size());
    }

    private static final class CapturingHttpClient extends HttpClient {
        final List<HttpRequest> requests = new ArrayList<>();

        @Override public Optional<CookieHandler> cookieHandler() { return Optional.empty(); }
        @Override public Optional<Duration> connectTimeout() { return Optional.empty(); }
        @Override public Redirect followRedirects() { return Redirect.NEVER; }
        @Override public Optional<ProxySelector> proxy() { return Optional.empty(); }
        @Override public SSLContext sslContext() { return null; }
        @Override public SSLParameters sslParameters() { return new SSLParameters(); }
        @Override public Optional<Authenticator> authenticator() { return Optional.empty(); }
        @Override public Version version() { return Version.HTTP_2; }
        @Override public Optional<Executor> executor() { return Optional.empty(); }

        @Override
        public <T> HttpResponse<T> send(HttpRequest request, HttpResponse.BodyHandler<T> responseBodyHandler) {
            throw new UnsupportedOperationException();
        }

        @Override
        @SuppressWarnings("unchecked")
        public <T> CompletableFuture<HttpResponse<T>> sendAsync(HttpRequest request, HttpResponse.BodyHandler<T> responseBodyHandler) {
            requests.add(request);
            return CompletableFuture.completedFuture((HttpResponse<T>) new SimpleStringResponse(request));
        }

        @Override
        public <T> CompletableFuture<HttpResponse<T>> sendAsync(HttpRequest request, HttpResponse.BodyHandler<T> responseBodyHandler, HttpResponse.PushPromiseHandler<T> pushPromiseHandler) {
            return sendAsync(request, responseBodyHandler);
        }
    }

    private record SimpleStringResponse(HttpRequest request) implements HttpResponse<String> {
        @Override public int statusCode() { return 200; }
        @Override public Optional<HttpResponse<String>> previousResponse() { return Optional.empty(); }
        @Override public HttpHeaders headers() { return HttpHeaders.of(Map.of(), (k, v) -> true); }
        @Override public String body() { return "{\"status\":\"queued\"}"; }
        @Override public Optional<SSLSession> sslSession() { return Optional.empty(); }
        @Override public URI uri() { return request.uri(); }
        @Override public HttpClient.Version version() { return HttpClient.Version.HTTP_2; }
    }

    private String readRequestBody(HttpRequest request) {
        StringBuilder sb = new StringBuilder();
        request.bodyPublisher().ifPresent(publisher -> publisher.subscribe(new Flow.Subscriber<>() {
            @Override
            public void onSubscribe(Flow.Subscription subscription) {
                subscription.request(Long.MAX_VALUE);
            }

            @Override
            public void onNext(ByteBuffer item) {
                byte[] bytes = new byte[item.remaining()];
                item.get(bytes);
                sb.append(new String(bytes, java.nio.charset.StandardCharsets.UTF_8));
            }

            @Override
            public void onError(Throwable throwable) {
                throw new RuntimeException(throwable);
            }

            @Override
            public void onComplete() {}
        }));
        return sb.toString();
    }
}
