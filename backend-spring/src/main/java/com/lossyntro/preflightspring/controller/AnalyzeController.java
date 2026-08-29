package com.lossyntro.preflightspring.controller;

import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.exception.InsufficientCreditsException;
import com.lossyntro.preflightspring.repository.UserRepository;
import com.lossyntro.preflightspring.service.CreditService;
import com.lossyntro.preflightspring.service.TokenEncryptionService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.ResourceAccessException;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/analyze")
@RequiredArgsConstructor
public class AnalyzeController {

    private final UserRepository userRepository;
    private final TokenEncryptionService tokenEncryptionService;
    private final CreditService creditService;

    @Value("${internal.api.key}")
    private String internalApiKey;

    @Value("${flask.service.base-url}")
    private String flaskBaseUrl;

    private RestTemplate restTemplate(){
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(15_000);  // status polls hit Redis only -- should never legitimately take this long
        return new RestTemplate(factory);
    }

    @PostMapping
    public ResponseEntity<?> analyze(@AuthenticationPrincipal OAuth2User principal,
                                     @RequestBody Map<String, String> body) {
        User user = userRepository.findByGithubId(Long.valueOf(principal.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        // getRemaining() can return null (unlimited) -- unboxing it straight
        // into <= 0 below would NPE for those accounts. Null-safe check.
        Integer remaining = creditService.getRemaining(user.getId());
        if (remaining != null && remaining <= 0){
            throw new InsufficientCreditsException();
        }

        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Key", internalApiKey);
        headers.setContentType(MediaType.APPLICATION_JSON);

        Map<String, Object> payload = new HashMap<>();
        payload.put("repo_url", body.get("repo_url"));
        payload.put("user_key", user.getId().toString());
        payload.put("github_token", tokenEncryptionService.decrypt(user.getGithubAccessTokenEncrypted()));
        // Both optional: absent for the single-service/monolithic path
        // (unchanged legacy behavior). When present, they came from a prior
        // /scan call -- scan_job_id lets Flask reuse that scan's cached tree
        // instead of refetching from GitHub, and service_dir is the service
        // the user picked from the menu. service_dir="" (repo root) is a
        // deliberate choice, distinct from "not provided", so this checks
        // containsKey rather than null -- an explicit JSON null degrades
        // harmlessly to the same "don't scope" behavior on the Flask side.
        if (body.get("scan_job_id") != null) {
            payload.put("scan_job_id", body.get("scan_job_id"));
        }
        if (body.containsKey("service_dir")) {
            payload.put("service_dir", body.get("service_dir"));
        }
        try {
            ResponseEntity<Map> resp = restTemplate().postForEntity(
                    flaskBaseUrl + "/api/analyze", new HttpEntity<>(payload, headers), Map.class);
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
                    .body(Map.of("error", "Analysis service is taking too long to respond. Try again shortly."));
        }
    }

    @GetMapping("/status/{jobId}")
    public ResponseEntity<?> status(@AuthenticationPrincipal OAuth2User principal, @PathVariable String jobId) {
        User user = userRepository.findByGithubId(Long.valueOf(principal.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));

        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Internal-Key", internalApiKey);

        String url = flaskBaseUrl + "/api/analyze/status/" + jobId + "?user_key=" + user.getId();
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
            // Flask didn't respond in time (or was unreachable) -- fail with a
            // real JSON body instead of falling through to Spring's HTML
            // Whitelabel page, which is what was producing the "non-JSON
            // response" the client saw.
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("error", "Analysis service is taking too long to respond. Try again shortly."));
        }
    }
}
