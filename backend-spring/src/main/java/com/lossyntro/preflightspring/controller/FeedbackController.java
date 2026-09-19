package com.lossyntro.preflightspring.controller;

import com.lossyntro.preflightspring.dto.FeedbackRequest;
import com.lossyntro.preflightspring.entity.FeedbackSubmission;
import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.repository.FeedbackSubmissionRepository;
import com.lossyntro.preflightspring.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/feedback")
@RequiredArgsConstructor
public class FeedbackController {

    private final FeedbackSubmissionRepository feedbackSubmissionRepository;
    private final UserRepository userRepository;

    @PostMapping
    public Map<String, Object> submitFeedback(@AuthenticationPrincipal OAuth2User principal, @RequestBody FeedbackRequest request) {
        User user = userRepository.findByGithubId(Long.valueOf(principal.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        Instant lastFeedbackAt = user.getFeedbackAt();
        if(lastFeedbackAt != null) {
            boolean isAtLeastOneHour = Duration.between(lastFeedbackAt, Instant.now()).toHours() >= 1;
            if (!isAtLeastOneHour) {
                Instant afterOneHour = lastFeedbackAt.plus(Duration.ofHours(1));
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED:" + afterOneHour.toEpochMilli());
            }
        }

        if (request.message() == null || request.message().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message is required");
        }

        FeedbackSubmission submission = new FeedbackSubmission();
        submission.setCategory(request.category());
        submission.setMessage(request.message().trim());
        submission.setUserName(user.getName());
        submission.setUserEmail(user.getEmail());
        feedbackSubmissionRepository.save(submission);

        user.setFeedbackAt(Instant.now());
        userRepository.save(user);

        return Map.of("status", "ok");
    }
}