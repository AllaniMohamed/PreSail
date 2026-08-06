package com.lossyntro.preflightspring.config;

import com.lossyntro.preflightspring.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientService;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Component
@RequiredArgsConstructor
public class GithubOAuthSuccessHandler implements AuthenticationSuccessHandler {

    private final OAuth2AuthorizedClientService authorizedClientService;
    private final UserService userService;

    @Override
    public void onAuthenticationSuccess(HttpServletRequest req, HttpServletResponse res,
                                        Authentication authentication) throws IOException {
        OAuth2AuthenticationToken oauthToken = (OAuth2AuthenticationToken) authentication;
        OAuth2AuthorizedClient client = authorizedClientService.loadAuthorizedClient(
                oauthToken.getAuthorizedClientRegistrationId(), oauthToken.getName());

        String accessToken = client.getAccessToken().getTokenValue();
        OAuth2User githubUser = oauthToken.getPrincipal();
        String githubLogin = githubUser.getAttribute("login");       // handle -- always present, use for identity/URLs
        String displayName = githubUser.getAttribute("name");
        userService.upsertFromGithubLogin(
                Long.valueOf(githubUser.getName()),
                displayName != null ? displayName : githubLogin,
                githubUser.getAttribute("avatar_url"),
                githubUser.getAttribute("email"),
                accessToken
        );

        res.sendRedirect("http://localhost:3000/analyze");
    }
}
