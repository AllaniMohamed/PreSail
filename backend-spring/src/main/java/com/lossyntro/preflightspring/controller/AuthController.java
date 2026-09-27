package com.lossyntro.preflightspring.controller;

import com.lossyntro.preflightspring.dto.CurrentLoginResponse;
import com.lossyntro.preflightspring.entity.MarketingContact;
import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.repository.CreditResetJobRepository;
import com.lossyntro.preflightspring.repository.MarketingContactRepository;
import com.lossyntro.preflightspring.repository.UserRepository;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final UserRepository userRepository;
    private final CreditResetJobRepository creditResetJobRepository;
    private final MarketingContactRepository marketingContactRepository;

    @GetMapping("/login")
    public ResponseEntity<Void> login() {
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create("/oauth2/authorization/github"))
                .build();
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@AuthenticationPrincipal OAuth2User principal) {
        if (principal == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Not logged in"));
        }
        Long githubId = Long.valueOf(principal.getName());
        User user = userRepository.findByGithubId(githubId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        return ResponseEntity.ok(new CurrentLoginResponse(
                user.getGithubId(),
                user.getName(),
                user.getEmail(),
                user.getAvatarUrl(),
                user.getCreatedAt(),
                user.getCredits()
        ));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(HttpServletRequest req) throws ServletException {
        req.logout();
        return ResponseEntity.ok(Map.of("message", "Logged out"));
    }

    @Transactional
    @DeleteMapping("/me")
    public ResponseEntity<?> deleteMe(@AuthenticationPrincipal OAuth2User principal,
                                      @RequestParam boolean keepMarketing,
                                      HttpServletRequest req) throws ServletException{
        if (principal == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Not logged in"));
        }
        Long githubId = Long.valueOf(principal.getName());
        User user = userRepository.findByGithubId(githubId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        String email = user.getEmail();
        boolean alreadyMarketing = marketingContactRepository.existsByEmail(email);
        if(keepMarketing && email != null && !email.isBlank() && !alreadyMarketing){
            MarketingContact contact = new MarketingContact();
            contact.setName(user.getName());
            contact.setEmail(email);
            marketingContactRepository.save(contact);
        }

        creditResetJobRepository.deleteByGithubIdInBatch(githubId);
        userRepository.delete(user);
        req.logout();
        return ResponseEntity.ok(Map.of("message", "Account deleted"));
    }
}
