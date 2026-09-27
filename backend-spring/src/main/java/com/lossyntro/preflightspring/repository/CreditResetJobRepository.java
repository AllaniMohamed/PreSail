package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.CreditResetJob;
import com.lossyntro.preflightspring.enums.CreditResetJobStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

public interface CreditResetJobRepository extends JpaRepository<CreditResetJob, Long> {

    @Modifying
    @Transactional
    @Query("DELETE FROM CreditResetJob c WHERE c.githubId = :githubId")
    void deleteByGithubIdInBatch(@Param("githubId") Long githubId);

    @Query("SELECT c.resetAt FROM CreditResetJob c WHERE c.githubId = :githubId AND c.status = CreditResetJobStatus.PENDING")
    Optional<Instant> findUserCreditResetTime(@Param("githubId") Long githubId);

    boolean existsByGithubIdAndStatus(Long githubId, CreditResetJobStatus creditResetJobStatus);
}
