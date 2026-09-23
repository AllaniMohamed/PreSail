package com.lossyntro.preflightspring.utils;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;

public final class NextTimeAfter {
    private NextTimeAfter(){
        throw new UnsupportedOperationException("Utility class; do not instantiate.");
    }
    public static void isItAfter(Instant lastTime, Integer mustBeAfterXHour){
        if(lastTime != null) {
            boolean isAtLeastOneHour = Duration.between(lastTime, Instant.now()).toHours() >= mustBeAfterXHour;
            if (!isAtLeastOneHour) {
                Instant afterHours = lastTime.plus(Duration.ofHours(mustBeAfterXHour));
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED:" + afterHours.toEpochMilli());
            }
        }
    }
}
