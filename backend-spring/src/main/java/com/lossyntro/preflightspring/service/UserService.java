package com.lossyntro.preflightspring.service;

import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.repository.UserRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final TokenEncryptionService tokenEncryptionService;
    private final GithubApiService githubApiService;

    @Transactional
    public User upsertFromGithubLogin(Long githubId, String githubLogin,
                                      String avatarUrl, String email, String accessToken) {
        if (email == null) {
            email = githubApiService.fetchPrimaryEmail(accessToken);
        }

        User user = userRepository.findByGithubId(githubId).orElseGet(User::new);
        user.setGithubId(githubId);
        user.setGithubLogin(githubLogin);
        user.setAvatarUrl(avatarUrl);
        if (email != null) user.setEmail(email);
        user.setGithubAccessTokenEncrypted(tokenEncryptionService.encrypt(accessToken));
        user.setUpdatedAt(Instant.now());

        return userRepository.save(user);
    }
}
