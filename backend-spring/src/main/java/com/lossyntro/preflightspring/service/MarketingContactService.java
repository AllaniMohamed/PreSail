package com.lossyntro.preflightspring.service;

import com.lossyntro.preflightspring.entity.MarketingContact;
import com.lossyntro.preflightspring.entity.User;
import com.lossyntro.preflightspring.repository.MarketingContactRepository;
import com.lossyntro.preflightspring.utils.CodeGenerator;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.Map;

import static com.lossyntro.preflightspring.utils.InternalRestTemplate.restTemplate;

@Service
@RequiredArgsConstructor
public class MarketingContactService {
    @Value("${internal.api.key}")
    private String internalApiKey;

    @Value("${mailer.service.base-url}")
    private String mailerBaseUrl;

    private final MarketingContactRepository marketingContactRepository;

    public void newContact(User user){
        String email = user.getEmail();
        boolean alreadyMarketing = marketingContactRepository.existsByEmail(email);
        if(email != null && !email.isBlank() && !alreadyMarketing) {
            MarketingContact contact = new MarketingContact();
            contact.setName(user.getName());
            contact.setEmail(email);

            String unsubscribeToken = CodeGenerator.generateUnsubscribeToken();
            while (marketingContactRepository.existsByUnsubscribeToken(unsubscribeToken)) {
                unsubscribeToken = CodeGenerator.generateUnsubscribeToken();
            }

            contact.setUnsubscribeToken(unsubscribeToken);
            marketingContactRepository.save(contact);


            HttpHeaders headers = new HttpHeaders();
            headers.set("X-Internal-Key", internalApiKey);
            headers.setContentType(MediaType.APPLICATION_JSON);

            Map<String, Object> payload = new HashMap<>();
            payload.put("template", "deletion");
            payload.put("to", user.getEmail());
            payload.put("data", Map.of("token", unsubscribeToken));

            try {
                restTemplate().postForEntity(
                        mailerBaseUrl + "/api/send", new HttpEntity<>(
                                payload, headers
                        ), Map.class
                );
            } catch (HttpStatusCodeException e) {
                throw new ResponseStatusException(
                        e.getStatusCode(),
                        e.getResponseBodyAsString(),
                        e);
            } catch (ResourceAccessException e) {
                // Mailer didn't respond in time (or was unreachable) -- fail with a
                // real JSON body instead of falling through to Spring's HTML
                // Whitelabel page, which is what was producing the "non-JSON
                // response" the client saw.
                throw new ResponseStatusException(
                        HttpStatus.SERVICE_UNAVAILABLE,
                        "Mailer service is taking too long to respond. Try again shortly.",
                        e
                );
            }
        }
    }
}
