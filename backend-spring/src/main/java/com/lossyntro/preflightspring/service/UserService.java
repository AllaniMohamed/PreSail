package com.lossyntro.preflightspring.service;

import com.lossyntro.preflightspring.entity.SignupHistory;
import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.repository.SignupHistoryRepository;
import com.lossyntro.preflightspring.repository.UserRepository;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final TokenEncryptionService tokenEncryptionService;
    private final GithubApiService githubApiService;
    private final SignupHistoryRepository signupHistoryRepository;
    private final CreditResetJobService creditResetJobService;

    @Transactional
    public void upsertFromGithubLogin(Long githubId, String githubLogin,
                                      String avatarUrl, String email, String accessToken) {
        if (email == null) {
            email = githubApiService.fetchPrimaryEmail(accessToken);
        }

        User user = userRepository.findByGithubId(githubId).orElse(null);
        boolean seenBefore = signupHistoryRepository.existsByGithubId(githubId);

        if(user == null){
            user = new User();
            user.setCredits(seenBefore ? 0 : User.DEFAULT_CREDITS);
        }

        user.setGithubId(githubId);
        user.setName(githubLogin);
        user.setAvatarUrl(avatarUrl);
        if (email != null) user.setEmail(email);
        user.setGithubAccessTokenEncrypted(tokenEncryptionService.encrypt(accessToken));
        user.setUpdatedAt(Instant.now());

        if(!seenBefore){
            SignupHistory signupHistory = new SignupHistory();
            signupHistory.setGithubId(githubId);
            signupHistoryRepository.save(signupHistory);
        }
        else{
            creditResetJobService.createJob(githubId);
        }

        userRepository.save(user);
    }
}
