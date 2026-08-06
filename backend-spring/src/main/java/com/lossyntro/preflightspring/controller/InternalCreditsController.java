package com.lossyntro.preflightspring.controller;

import com.lossyntro.preflightspring.exception.InsufficientCreditsException;
import com.lossyntro.preflightspring.service.CreditService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/internal/credits")
@RequiredArgsConstructor
public class InternalCreditsController {

    private final CreditService creditService;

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
}
