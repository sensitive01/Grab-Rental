package com.grabrentals.security;

import com.grabrentals.common.response.ApiResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.io.OutputStream;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final CustomUserDetailsService userDetailsService;
    private final ObjectMapper objectMapper;

    @Value("${app.cors.allowed-origins:http://localhost:3000}")
    private String allowedOrigins;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .headers(headers -> {
                headers.frameOptions(frame -> frame.deny());
                headers.contentTypeOptions(org.springframework.security.config.Customizer.withDefaults());
                headers.httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31536000));
                headers.referrerPolicy(referrer -> referrer.policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN));
                headers.contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'self'; frame-ancestors 'none'; object-src 'none';"));
            })
            .authorizeHttpRequests(auth -> auth
                // Allow CORS preflight requests
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                // Public auth endpoints
                .requestMatchers(HttpMethod.POST, "/api/auth/register/customer", "/api/auth/register/vendor", "/api/auth/register/fleet", "/api/auth/login", "/api/auth/otp/**", "/api/auth/reset-password", "/api/auth/reset-password/**", "/api/auth/forgot-password").permitAll()
                // Public upload endpoints for onboarding / registration document uploads
                .requestMatchers(HttpMethod.POST,
                    "/api/vendor/vehicles/upload",
                    "/api/fleet/vehicles/upload",
                    "/api/vendor/drivers/upload",
                    "/api/fleet/drivers/upload",
                    "/api/vendor/profile/upload",
                    "/api/vendor/compliance/upload",
                    "/api/admin/models/upload",
                    "/api/admin/promo-popup/upload",
                    "/api/admin/banners/upload"
                ).permitAll()
                // Public vehicle search & catalog
                .requestMatchers(HttpMethod.GET, "/api/vehicles/**").permitAll()
                // Public dynamic booking invoices and vouchers for WhatsApp and customer download
                .requestMatchers(HttpMethod.GET, "/api/public/bookings/**").permitAll()
                // Public banners, promo popup, coupon validation, UPI checkout, public Razorpay links/webhooks, customer enquiries, and search history logging
                .requestMatchers("/api/coupons/**", "/api/promo-popup/**", "/api/banners/**", "/api/upi/**", "/api/public/payments/**", "/api/enquiries", "/api/enquiries/**", "/api/search-history", "/api/search-history/**").permitAll()
                // Role-based endpoints
                .requestMatchers("/api/customer/**").authenticated()
                .requestMatchers("/api/driver/**").hasAnyRole("DRIVER", "FLEET", "VENDOR", "ADMIN")
                .requestMatchers("/api/vendor/**", "/api/fleet/**").hasAnyRole("FLEET", "VENDOR", "ADMIN", "DRIVER")
                .requestMatchers("/api/admin/enquiries", "/api/admin/enquiries/**", "/api/admin/search-history", "/api/admin/search-history/**").hasAnyRole("ADMIN", "OPERATIONS")
                .requestMatchers("/api/operations/**").hasAnyRole("OPERATIONS", "ADMIN")
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                // Currently authenticated user info
                .requestMatchers("/api/auth/me").authenticated()
                // Any other request must be authenticated
                .anyRequest().authenticated()
            )
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, authException) -> {
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    ApiResponse<Void> apiResponse = ApiResponse.<Void>builder()
                            .success(false)
                            .message("Authentication required: " + authException.getMessage())
                            .data(null)
                            .path(request.getRequestURI())
                            .timestamp(Instant.now())
                            .build();
                    OutputStream out = response.getOutputStream();
                    objectMapper.writeValue(out, apiResponse);
                    out.flush();
                })
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    ApiResponse<Void> apiResponse = ApiResponse.<Void>builder()
                            .success(false)
                            .message("Access denied: You do not have permission to access this resource")
                            .data(null)
                            .path(request.getRequestURI())
                            .timestamp(Instant.now())
                            .build();
                    OutputStream out = response.getOutputStream();
                    objectMapper.writeValue(out, apiResponse);
                    out.flush();
                })
            )
            .authenticationProvider(authenticationProvider())
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();

        configuration.setAllowedOrigins(origins);
        configuration.setAllowedOriginPatterns(List.of(
                "http://localhost:[*]",
                "http://127.0.0.1:[*]",
                "https://*.vercel.app",
                "https://*.onrender.com"
        ));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setExposedHeaders(List.of("Authorization", "Content-Disposition"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider();
        authProvider.setUserDetailsService(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }
}
