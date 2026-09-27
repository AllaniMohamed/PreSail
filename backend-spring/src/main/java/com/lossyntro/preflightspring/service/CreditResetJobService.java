package com.lossyntro.preflightspring.service;

import com.lossyntro.preflightspring.entity.CreditResetJob;
import com.lossyntro.preflightspring.enums.CreditResetJobStatus;
import com.lossyntro.preflightspring.exception.InsufficientCreditsException;
import com.lossyntro.preflightspring.repository.CreditResetJobRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;

@Service
@RequiredArgsConstructor
public class CreditResetJobService {
    private final CreditResetJobRepository creditResetJobRepository;

    public void createJob(Long githubId){
        if(creditResetJobRepository.existsByGithubIdAndStatus(githubId, CreditResetJobStatus.PENDING)) return;
        CreditResetJob newJob = new CreditResetJob();
        newJob.setGithubId(githubId);
        newJob.setResetAt(Instant.now().plus(Duration.ofHours(48)));
        creditResetJobRepository.save(newJob);
    }

    public boolean hasPendingJob(Long githubId){
        return creditResetJobRepository.existsByGithubIdAndStatus(githubId, CreditResetJobStatus.PENDING);
    }

    public InsufficientCreditsException insufficientCreditsException(Long githubId){
        Instant resetTime = creditResetJobRepository.findUserCreditResetTime(githubId).orElse(null);
        if(resetTime == null){
            return new InsufficientCreditsException();
        }
        else{
            return new InsufficientCreditsException("RESET_TIME:" + resetTime.toEpochMilli());
        }
    }
}
