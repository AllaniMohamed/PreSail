package com.lossyntro.preflightspring.controller;

import com.lossyntro.preflightspring.dto.CreditResetRequest;
import com.lossyntro.preflightspring.entity.CreditResetJob;
import com.lossyntro.preflightspring.enums.CreditResetJobStatus;
import com.lossyntro.preflightspring.exception.InsufficientCreditsException;
import com.lossyntro.preflightspring.repository.CreditResetJobRepository;
import com.lossyntro.preflightspring.service.CreditResetJobService;
import com.lossyntro.preflightspring.service.CreditService;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/internal/credits")
@RequiredArgsConstructor
public class InternalCreditsController {

    private final CreditService creditService;
    private final CreditResetJobRepository creditResetJobRepository;

    @GetMapping("/{userId}")
    public ResponseEntity<?> check(@PathVariable Long userId) {
        return ResponseEntity.ok(Map.of("remaining", creditService.getRemaining(userId)));
    }

    @PostMapping("/{userId}/decrement")
    public ResponseEntity<?> decrement(@PathVariable Long userId, @RequestBody Map<String, String> body) {
        String jobId = body.get("job_id");
        if (jobId == null || jobId.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "job_id is required"));
        }
        try {
            var result = creditService.decrementIfNotAlreadyProcessed(userId, jobId);
            return ResponseEntity.ok(Map.of("remaining", result.remaining(), "charged", result.charged()));
        } catch (InsufficientCreditsException e) {
            return ResponseEntity.status(402).body(Map.of("error", "No credits remaining"));
        }
    }

    @PostMapping("/reset")
    @Transactional
    public ResponseEntity<?> reset(@RequestBody CreditResetRequest req){
        CreditResetJob job = creditResetJobRepository.findById(req.jobId()).orElse(null);
        if(job == null || job.getStatus() == CreditResetJobStatus.DONE){
            return ResponseEntity.ok().build();
        }
        creditService.resetCredits(req.githubId());
        job.setStatus(CreditResetJobStatus.DONE);
        job.setUpdatedAt(Instant.now());
        try {
            creditResetJobRepository.save(job);
        } catch (DataIntegrityViolationException ignored) {}
        return ResponseEntity.ok().build();
    }
}
