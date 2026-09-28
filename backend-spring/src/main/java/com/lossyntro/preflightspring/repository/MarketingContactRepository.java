package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.MarketingContact;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface MarketingContactRepository extends JpaRepository<MarketingContact, Long> {
    boolean existsByEmail(String email);

    boolean existsByUnsubscribeToken(String unsubscribeToken);

    Optional<MarketingContact> findByUnsubscribeToken(String unsubscribeToken);
}
