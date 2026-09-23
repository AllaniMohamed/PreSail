package com.lossyntro.preflightspring.controller;

import com.lossyntro.preflightspring.dto.ReviewRequest;
import com.lossyntro.preflightspring.entity.Review;
import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.repository.ReviewRepository;
import com.lossyntro.preflightspring.repository.UserRepository;
import com.lossyntro.preflightspring.service.ReviewService;
import com.lossyntro.preflightspring.utils.NextTimeAfter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/review")
@RequiredArgsConstructor
public class ReviewController {

    private final ReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final ReviewService reviewService;

    @PostMapping
    public ResponseEntity<?> submitReview(@AuthenticationPrincipal OAuth2User principal,
                                       @RequestBody ReviewRequest request){
        User user = userRepository.findByGithubId(Long.valueOf(principal.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        boolean submittedReviewBefore = reviewRepository.existsByGithubId(user.getGithubId());
        if (submittedReviewBefore){
            Review latestReview = reviewRepository.findLatestByGithubId(user.getGithubId()).orElseThrow();
            NextTimeAfter.isItAfter(latestReview.getCreatedAt(), 3);
        }

        if (request.message() == null || request.message().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message is required");
        }

        if(request.rating() < 1 || request.rating() > 5){
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rating must be valid between 1 and 5 stars");
        }

        return reviewService.addReview(user,request);
    }
}
