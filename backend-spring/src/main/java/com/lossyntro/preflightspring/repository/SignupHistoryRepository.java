package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.SignupHistory;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SignupHistoryRepository extends JpaRepository<SignupHistory, Long> {
    boolean existsByGithubId(Long githubId);
}
