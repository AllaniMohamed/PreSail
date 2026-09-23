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

    public Integer getRemaining(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return user.getCredits(); // null = unlimited, if you ever want that escape hatch again
    }

    @Transactional
    public DecrementResult decrementIfNotAlreadyProcessed(Long userId, String jobId) {
        if (transactionRepository.existsByJobId(jobId)) {
            // Already charged for this exact job -- a retry, not a new charge.
            return new DecrementResult(getRemaining(userId), false);
        }

        int updated = userRepository.decrementIfPositive(userId);
        if (updated == 0) {
            throw new InsufficientCreditsException();
        }

        transactionRepository.save(newTransaction(userId, jobId));
        return new DecrementResult(getRemaining(userId), true);
    }

    private CreditTransaction newTransaction(Long userId, String jobId) {
        CreditTransaction tx = new CreditTransaction();
        tx.setUserId(userId);
        tx.setJobId(jobId);
        return tx;
    }

    public record DecrementResult(Integer remaining, boolean charged) {}
}