package com.lossyntro.preflightspring.service;

import com.lossyntro.preflightspring.entity.CreditTransaction;
import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.exception.InsufficientCreditsException;
import com.lossyntro.preflightspring.repository.CreditTransactionRepository;
import com.lossyntro.preflightspring.repository.UserRepository;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class CreditService {

    private final UserRepository userRepository;
    private final CreditTransactionRepository transactionRepository;
    private final CreditResetJobService creditResetJobService;

    public Integer getRemaining(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return user.getCredits(); // null = unlimited, if you ever want that escape hatch again
    }

    public void resetCredits(Long githubId){
        User user = userRepository.findByGithubId(githubId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if(user.getCredits() < User.DEFAULT_CREDITS) {
            userRepository.resetCredits(githubId, User.DEFAULT_CREDITS);
        }
    }

    @Transactional
    public DecrementResult decrementIfNotAlreadyProcessed(Long userId, String jobId) {
        if (transactionRepository.existsByJobId(jobId)) {
            return new DecrementResult(getRemaining(userId), false);
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        Integer oldCredits = user.getCredits();

        int updated = userRepository.decrementIfPositive(userId);
        if (updated == 0) {
            throw creditResetJobService.insufficientCreditsException(user.getGithubId());
        }

        // Reload to see the new value (the bulk update bypassed the context)
        User refreshed = userRepository.findById(userId).orElseThrow();
        Integer newCredits = refreshed.getCredits();

        Long githubId = refreshed.getGithubId();
        if (oldCredits > newCredits
                && newCredits < User.DEFAULT_CREDITS
                && !creditResetJobService.hasPendingJob(githubId)) {
            creditResetJobService.createJob(githubId);
        }

        transactionRepository.save(newTransaction(userId, jobId));
        return new DecrementResult(newCredits, true);
    }

    private CreditTransaction newTransaction(Long userId, String jobId) {
        CreditTransaction tx = new CreditTransaction();
        tx.setUserId(userId);
        tx.setJobId(jobId);
        return tx;
    }

    public record DecrementResult(Integer remaining, boolean charged) {}
}