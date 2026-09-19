package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.MarketingContact;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MarketingContactRepository extends JpaRepository<MarketingContact, Long> {
    boolean existsByEmail(String email);
}
