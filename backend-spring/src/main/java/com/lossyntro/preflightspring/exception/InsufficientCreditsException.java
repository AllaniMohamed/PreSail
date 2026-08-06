package com.lossyntro.preflightspring.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.PAYMENT_REQUIRED)  // 402 Payment Required
public class InsufficientCreditsException extends RuntimeException {

    public InsufficientCreditsException() {
        super("Insufficient credits to perform this operation.");
    }

    public InsufficientCreditsException(String message) {
        super(message);
    }

    public InsufficientCreditsException(String message, Throwable cause) {
        super(message, cause);
    }
}
