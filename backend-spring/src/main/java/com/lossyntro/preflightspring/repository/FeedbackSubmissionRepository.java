package com.lossyntro.preflightspring.repository;

import com.lossyntro.preflightspring.entity.FeedbackSubmission;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeedbackSubmissionRepository extends JpaRepository<FeedbackSubmission, Long> {
}
