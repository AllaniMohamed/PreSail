package com.lossyntro.preflightspring.service;

import com.lossyntro.preflightspring.dto.ReviewRequest;
import com.lossyntro.preflightspring.entity.ReferralCode;
import com.lossyntro.preflightspring.entity.Review;
import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.repository.ReferralCodeRepository;
import com.lossyntro.preflightspring.repository.ReviewRepository;
import com.lossyntro.preflightspring.utils.CodeGenerator;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;

import java.util.HashMap;
import java.util.Map;

import static com.lossyntro.preflightspring.utils.InternalRestTemplate.restTemplate;

@Service
@RequiredArgsConstructor
public class ReviewService {
    private final ReviewRepository reviewRepository;
    private final ReferralCodeRepository referralCodeRepository;

    @Value("${internal.api.key}")
    private String internalApiKey;

    @Value("${mailer.service.base-url}")
    private String mailerBaseUrl;

    @Transactional
    public ResponseEntity<?> addReview(User user, ReviewRequest request){
        Review review = new Review();
        review.setGithubId(user.getGithubId());
        review.setRating(request.rating());
        review.setMessage(request.message());
        review.setIncludeProfile(request.includeProfile());
        reviewRepository.save(review);

        boolean hasReferral = referralCodeRepository.existsByRelatedGithubId(user.getGithubId());
        if(!hasReferral){
            String code = CodeGenerator.generateReferralCode();
            while (referralCodeRepository.existsByUserCode(code)){
                code = CodeGenerator.generateReferralCode();
            }

            ReferralCode referralCode = new ReferralCode();
            referralCode.setRelatedGithubId(user.getGithubId());
            referralCode.setUserCode(code);
            referralCodeRepository.save(referralCode);

            HttpHeaders headers = new HttpHeaders();
            headers.set("X-Internal-Key", internalApiKey);
            headers.setContentType(MediaType.APPLICATION_JSON);

            Map<String, Object> payload = new HashMap<>();
            payload.put("template","review");
            payload.put("to",user.getEmail());

            Map<String, String> data = new HashMap<>();
            data.put("code",code); data.put("name",user.getName());
            payload.put("data",data);

            try{
                ResponseEntity<Map> resp = restTemplate().postForEntity(
                        mailerBaseUrl + "/api/send", new HttpEntity<>(
                                payload,headers
                        ), Map.class
                );
                return ResponseEntity.status(resp.getStatusCode()).body(resp.getBody());
            } catch (HttpStatusCodeException e) {
                return ResponseEntity.status(e.getStatusCode())
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(e.getResponseBodyAsString());
            } catch (ResourceAccessException e) {
                // Mailer didn't respond in time (or was unreachable) -- fail with a
                // real JSON body instead of falling through to Spring's HTML
                // Whitelabel page, which is what was producing the "non-JSON
                // response" the client saw.
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("error", "Mailer service is taking too long to respond. Try again shortly."));
            }
        }
        return ResponseEntity.ok(Map.of("status","ok"));
    }
}
