package com.lossyntro.preflightspring.utils;

import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestTemplate;

public final class InternalRestTemplate {
    private InternalRestTemplate() {
        throw new UnsupportedOperationException("Utility class; do not instantiate.");
    }
    public static RestTemplate restTemplate(){
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(15_000);  // status polls hit Redis only -- should never legitimately take this long
        return new RestTemplate(factory);
    }
}
