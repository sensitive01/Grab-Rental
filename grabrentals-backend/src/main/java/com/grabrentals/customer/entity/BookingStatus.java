package com.grabrentals.customer.entity;

public enum BookingStatus {
    PENDING_PAYMENT,
    PENDING_PAYMENT_VERIFICATION,
    PENDING_ALLOCATION,
    ASSIGNED_TO_VENDOR,
    CONFIRMED,
    REASSIGN_REQUIRED,
    ON_THE_WAY,
    IN_TRANSIT,
    COMPLETED,
    CANCELLED,
    EXPIRED
}
