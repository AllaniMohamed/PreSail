package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.ReferralCode;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReferralCodeRepository extends JpaRepository<ReferralCode, Long> {
    boolean existsByRelatedGithubId(Long relatedGithubId);

    boolean existsByUserCode(String userCode);
}
