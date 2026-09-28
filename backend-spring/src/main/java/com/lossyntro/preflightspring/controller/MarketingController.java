package com.lossyntro.preflightspring.controller;

import com.lossyntro.preflightspring.entity.MarketingContact;
import com.lossyntro.preflightspring.repository.MarketingContactRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/marketing")
@RequiredArgsConstructor

public class MarketingController {
    private final MarketingContactRepository marketingContactRepository;

    @GetMapping("/unsubscribe")
    public ResponseEntity<?> unsubscribe(@RequestParam String token){
        MarketingContact contact = marketingContactRepository.findByUnsubscribeToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if(contact.isSubscribed()){
            contact.unsubscribe();
            marketingContactRepository.save(contact);
            return ResponseEntity.ok(Map.of("success", "You've successfully unsubscribed from our marketing list !!"));
        }
        else{
            return ResponseEntity.ok(Map.of("success", "You've already unsubscribed before from our marketing list !!"));
        }
    }
}
