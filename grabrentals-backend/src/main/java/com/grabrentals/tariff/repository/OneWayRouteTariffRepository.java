package com.grabrentals.tariff.repository;

import com.grabrentals.tariff.entity.OneWayRouteTariff;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface OneWayRouteTariffRepository extends JpaRepository<OneWayRouteTariff, UUID> {
    List<OneWayRouteTariff> findByStatusOrderByFromCityAscToCityAsc(String status);
    List<OneWayRouteTariff> findAllByOrderByCreatedAtDesc();
}
