package com.lossyntro.preflightspring.controller;

import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.exception.InsufficientCreditsException;
import com.lossyntro.preflightspring.repository.UserRepository;
import com.lossyntro.preflightspring.service.CreditResetJobService;
import com.lossyntro.preflightspring.service.CreditService;
import com.lossyntro.preflightspring.service.GithubAppService;
import com.lossyntro.preflightspring.service.TokenEncryptionService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.client.ResourceAccessException;

import java.util.HashMap;
import java.util.Map;

import static com.lossyntro.preflightspring.utils.InternalRestTemplate.restTemplate;

/**
 * Proxies the /scan step that precedes /analyze: fetches a repo's tree and
 * classifies its architecture without running the LLM, so the frontend can
 * either auto-continue straight to /analyze (single-service / monolithic)
 * or show a "which service?" picker (microservices) before anything gets
 * charged. Mirrors AnalyzeController's proxy pattern exactly -- same auth
 * lookup, same header/timeout setup, same error shapes -- since Flask
 * treats /scan and /analyze as siblings behind the same internal auth.
 */
@RestController
@RequestMapping("/api/scan")
@RequiredArgsConstructor
public class ScanController {

    private final GithubAppService githubAppService;
    private final UserRepository userRepository;
    private final TokenEncryptionService tokenEncryptionService;
    private final CreditService creditService;
    private final CreditResetJobService creditResetJobService;

    @Value("${internal.api.key}")
    private String internalApiKey;

    @Value("${flask.service.base-url}")
    private String flaskBaseUrl;

    @PostMapping
    public ResponseEntity<?> scan(@AuthenticationPrincipal OAuth2User principal,
                                  @RequestBody Map<String, String> body) {
        User user = userRepository.findByGithubId(Long.valueOf(principal.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        // /scan never spends a credit -- charging only happens when /analyze
        // actually completes -- but it's gated the same way /analyze is, so
        // it can't be used as a free, unlimited "hit GitHub on our behalf"
        // endpoint by a zero-credit account. getRemaining() can be null
        // (unlimited), so this is a null-safe check.
        Integer remaining = creditService.getRemaining(user.getId());
        if (remaining != null && remaining <= 0) {
            throw creditResetJobService.insufficientCreditsException(user.getGithubId());
        }

        // -- private-repo gate --------------------------------------------------
        // Runs BEFORE Flask: public repos fast-path through with the user's
        // token (exactly today's behavior), private ones resolve to an App
        // installation token, and uninstalled ones get the install prompt
        // synchronously -- the frontend never enters the job/poll loop for
        // a repo it can't read. Rejections here never touch Flask, so no
        // fail-cooldown is set: these are user-actionable, not backend ills.
        String userToken = user.getGithubAccessTokenEncrypted() != null
                ? tokenEncryptionService.decrypt(user.getGithubAccessTokenEncrypted())
                : null;

        GithubAppService.RepoAccess access =
                githubAppService.resolveRepoToken(body.get("repo_url"), userToken);

        if (access.installUrl() != null) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("code", "app_install_required",
                            "error", "This repository is private (or invisible to us). "
                                    + "Install the Preflight GitHub App to analyze it.",
                            "install_url", access.installUrl()));
        }
        if (access.notFound() != null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("error", access.notFound()));
        }
        if (access.serviceError() != null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("error", access.serviceError()));
        }

        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Key", internalApiKey);
        headers.setContentType(MediaType.APPLICATION_JSON);

        // Note: HashMap, not Map.of -- Map.of NPEs on a null token, and a
        // public repo scanned with a dead user token legitimately resolves
        // to token=null (Flask reads github_token via body.get → None).
        Map<String, Object> payload = new HashMap<>();
        payload.put("repo_url", body.get("repo_url"));
        payload.put("user_key", user.getId().toString());
        if (access.token() != null) {
            payload.put("github_token", access.token());
        }
        try {
            ResponseEntity<Map> resp = restTemplate().postForEntity(
                    flaskBaseUrl + "/api/scan", new HttpEntity<>(payload, headers), Map.class);
            return ResponseEntity.status(resp.getStatusCode()).body(resp.getBody());
        } catch (HttpStatusCodeException e) {
            return ResponseEntity.status(e.getStatusCode())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(e.getResponseBodyAsString());
        } catch (ResourceAccessException e) {
            // Flask didn't respond in time (or was unreachable) -- fail with a
            // real JSON body instead of falling through to Spring's HTML
            // Whitelabel page, which is what was producing the "non-JSON
            // response" the client saw.
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("error", "Scan service is taking too long to respond. Try again shortly."));
        }
    }

    @GetMapping("/status/{jobId}")
    public ResponseEntity<?> status(@AuthenticationPrincipal OAuth2User principal, @PathVariable String jobId) {
        User user = userRepository.findByGithubId(Long.valueOf(principal.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Key", internalApiKey);

        String url = flaskBaseUrl + "/api/scan/status/" + jobId + "?user_key=" + user.getId();
        try {
            ResponseEntity<Map> resp = restTemplate().exchange(url, HttpMethod.GET, new HttpEntity<>(headers), Map.class);
            return ResponseEntity.status(resp.getStatusCode()).body(resp.getBody());
        } catch (HttpStatusCodeException e) {
            // Flask returned a real error body (job failed, not found, etc) --
            // forward it as-is instead of letting Spring's default handler
            // replace it with a generic Whitelabel response.
            return ResponseEntity.status(e.getStatusCode())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(e.getResponseBodyAsString());
        } catch (ResourceAccessException e) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("error", "Scan service is taking too long to respond. Try again shortly."));
        }
    }
}
