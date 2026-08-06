package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.CreditTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CreditTransactionRepository extends JpaRepository<CreditTransaction, Long> {
    boolean existsByJobId(String jobId);
}